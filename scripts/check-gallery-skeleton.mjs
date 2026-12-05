import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGallerySkeleton(browser, base) {
  const report = []
  for (const library of ['default', 'glass']) for (const preference of ['normal', 'system', 'app']) {
    const compact = preference !== 'normal'
    const page = await browser.newPage({ viewport: { width: compact ? 320 : 1226, height: 1100 },
      reducedMotion: preference === 'system' ? 'reduce' : 'no-preference' })
    try {
      const url = new URL(base)
      url.hash = library
      url.searchParams.set('mode', compact ? 'light' : 'dark')
      if (preference === 'app') url.searchParams.set('motion', 'reduced')
      // Hold the real decode result until the test has observed the loading cue.
      // The photograph still has to load and decode before the UI becomes ready.
      await page.addInitScript(() => {
        const decode = HTMLImageElement.prototype.decode
        const pending = new Promise(resolve => { window.releaseCoverDecode = resolve })
        HTMLImageElement.prototype.decode = function () {
          const result = decode.call(this)
          return this.src.includes('little-bahama-bank') ? Promise.all([result, pending]).then(() => {}) : result
        }
      })
      await page.goto(url.href)
      const card = page.locator('[data-component="' + (library === 'glass' ? 'glass-skeleton' : 'skeleton') + '"]')
      const region = card.locator('.eu-show-skeleton-frame')
      const holder = region.locator('.eu-show-skeleton-placeholder')
      const shape = holder.locator('.eu-show-skeleton-cover')
      await expect(region).toHaveAttribute('aria-busy', 'true')
      await expect(holder).toBeVisible()
      await expect(holder).toHaveCSS('opacity', '1')
      await expect(holder).toHaveAttribute('aria-hidden', 'true')
      await expect(holder.locator('button, a, input, [tabindex]')).toHaveCount(0)
      assert.equal(await shape.getAttribute('aria-hidden'), 'true')
      const motion = await shape.evaluate(element => getComputedStyle(element, '::after').animationName)
      assert.equal(motion === 'none', compact)
      const dimensions = locator => locator.evaluate(element => [element.offsetWidth, element.offsetHeight])
      const outline = async cover => ({ frame: await dimensions(region), cover: await dimensions(cover) })
      const waiting = await outline(shape)
      const armFade = () => region.evaluate(el => {
        el.coverTransitions = null
        el.addEventListener('transitionrun', function pause(event) {
          if (!event.target.matches('figure') || event.propertyName !== 'opacity') return
          el.removeEventListener('transitionrun', pause)
          el.coverTransitions = el.getAnimations({ subtree: true })
            .filter(animation => animation.effect.target.matches('.eu-show-skeleton-item') &&
              animation.transitionProperty !== 'visibility')
          for (const animation of el.coverTransitions) {
            animation.pause()
            animation.currentTime = Math.min(75, animation.effect.getTiming().duration / 2)
          }
        })
      })
      const fadeFrame = async () => {
        await expect.poll(() => region.evaluate(el => el.coverTransitions?.length ?? 0)).toBe(2)
        const frame = await region.evaluate(el => {
          const cover = el.querySelector('figure')
          const placeholder = el.querySelector('.eu-show-skeleton-placeholder')
          const style = getComputedStyle(cover)
          const box = node => {
            const { x, y, width, height } = node.querySelector('.eu-show-skeleton-cover').getBoundingClientRect()
            return [x, y, width, height]
          }
          return { cover: Number(style.opacity), placeholder: Number(getComputedStyle(placeholder).opacity),
            translate: style.translate, scale: style.scale, transform: style.transform,
            coverBox: box(cover), placeholderBox: box(placeholder),
            startingCover: Number(el.coverTransitions.find(a => a.effect.target === cover).effect.getKeyframes()[0].opacity),
            properties: el.coverTransitions.map(animation => animation.transitionProperty) }
        })
        assert(frame.cover > 0 && frame.cover < 1 && frame.placeholder > 0 && frame.placeholder < 1)
        assert.deepEqual(frame.properties, ['opacity', 'opacity'])
        assert.deepEqual([frame.translate, frame.scale, frame.transform], ['none', 'none', 'none'])
        assert.deepEqual(frame.coverBox, frame.placeholderBox, 'The two painted layers must keep the same geometry')
        return frame
      }
      const settleFade = () => region.evaluate(el => { for (const animation of el.coverTransitions) animation.finish() })
      if (!compact) await armFade()
      await page.evaluate(() => window.releaseCoverDecode())
      await expect(region.getByRole('img', { name: '小巴哈马浅滩的卫星照片' })).toBeVisible()
      await expect(region).toHaveAttribute('aria-busy', 'false')
      let intermediate
      if (!compact) {
        intermediate = await fadeFrame()
        await settleFade()
      } else {
        assert.equal(await region.locator('figure').evaluate(el => el.getAnimations().length), 0)
      }
      const ready = await outline(region.getByRole('img'))
      assert.deepEqual(ready, waiting, 'Decoding the image must preserve the reserved geometry')
      if (!compact) await armFade()
      await card.getByRole('button', { name: '查看骨架' }).click()
      await expect(region).toHaveAttribute('aria-busy', 'true')
      await expect(holder).toHaveAttribute('aria-hidden', 'true')
      await expect(region.getByRole('img')).toHaveCount(0)
      let reverse, continued
      if (!compact) {
        reverse = await fadeFrame()
        assert.equal(reverse.startingCover, 1)
        await armFade()
      }
      await card.getByRole('button', { name: '查看封面' }).press('Enter')
      if (!compact) {
        continued = await fadeFrame()
        assert(Math.abs(continued.startingCover - reverse.cover) < .03, 'Rapid reversal must start from the current opacity')
        await settleFade()
      }
      await expect(region).toHaveAttribute('aria-busy', 'false')
      assert.deepEqual(await outline(region.getByRole('img')), waiting)
      if (!compact) {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await card.getByRole('button', { name: '查看骨架' }).click()
        await expect.poll(() => shape.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('none')
      }
      report.push({ library, preference, motion, waiting, ready, intermediate, reverse, continued })
    } finally { await page.close() }
  }

  const page = await browser.newPage({ reducedMotion: 'reduce' })
  try {
    const cover = '**/little-bahama-bank-*.jpg'
    await page.route(cover, route => route.abort())
    await page.goto(base)
    const card = page.locator('[data-component=skeleton]')
    const region = card.locator('.eu-show-skeleton-frame')
    await expect(region.getByRole('alert')).toHaveText('封面载入失败')
    await expect(region).toHaveAttribute('aria-busy', 'false')
    await page.unroute(cover)
    await card.getByRole('button', { name: '重试' }).click()
    await expect(region.getByRole('img')).toBeVisible()
    await expect(region).toHaveAttribute('aria-busy', 'false')
  } finally { await page.close() }
  return { cases: report, retryRestoredImage: true }
}
