import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkGallerySkeleton(browser, base) {
  const report = []
  for (const library of ['default', 'glass']) for (const compact of [false, true]) {
    const page = await browser.newPage({ viewport: { width: compact ? 320 : 1226, height: 1100 },
      reducedMotion: compact ? 'reduce' : 'no-preference' })
    try {
      const url = new URL(base)
      url.hash = library
      url.searchParams.set('mode', compact ? 'light' : 'dark')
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
      await region.evaluate(el => {
        el.addEventListener('transitionrun', event => {
          if (!event.target.matches('figure') || event.propertyName !== 'opacity') return
          el.coverTransitions = el.getAnimations({ subtree: true })
            .filter(animation => animation.effect.target.closest('.eu-show-skeleton-item') &&
              ['opacity', 'translate'].includes(animation.transitionProperty))
          for (const animation of el.coverTransitions) {
            animation.pause()
            animation.currentTime = 75
          }
        })
      })
      await page.evaluate(() => window.releaseCoverDecode())
      await expect(region.getByRole('img', { name: '小巴哈马浅滩的卫星照片' })).toBeVisible()
      await expect(region).toHaveAttribute('aria-busy', 'false')
      let intermediate
      if (!compact) {
        await expect.poll(() => region.evaluate(el => el.coverTransitions?.length ?? 0)).toBeGreaterThan(1)
        intermediate = await region.evaluate(el => ({
          cover: Number(getComputedStyle(el.querySelector('figure')).opacity),
          placeholder: Number(getComputedStyle(el.querySelector('.eu-show-skeleton-placeholder')).opacity),
          translate: getComputedStyle(el.querySelector('figure')).translate
        }))
        assert(intermediate.cover > 0 && intermediate.cover < 1)
        assert(intermediate.placeholder > 0 && intermediate.placeholder < 1)
        assert.notEqual(intermediate.translate, 'none')
        await region.evaluate(el => { for (const animation of el.coverTransitions) animation.finish() })
      } else {
        assert.equal(await region.locator('figure').evaluate(el => el.getAnimations().length), 0)
      }
      const ready = await outline(region.getByRole('img'))
      assert.deepEqual(ready, waiting, 'Decoding the image must preserve the reserved geometry')
      await card.getByRole('button', { name: '查看骨架' }).click()
      await expect(region).toHaveAttribute('aria-busy', 'true')
      await expect(holder).toHaveAttribute('aria-hidden', 'true')
      await expect(region.getByRole('img')).toHaveCount(0)
      await card.getByRole('button', { name: '查看封面' }).click()
      await expect(region).toHaveAttribute('aria-busy', 'false')
      assert.deepEqual(await outline(region.getByRole('img')), waiting)
      if (!compact) {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await card.getByRole('button', { name: '查看骨架' }).click()
        await expect.poll(() => shape.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('none')
      }
      report.push({ library, compact, motion, waiting, ready, intermediate })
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
