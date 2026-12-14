import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkSkeletonSweep } from './check-skeleton-sweep.mjs'

async function checkVisibility(holder, card) {
  const sweep = await holder.evaluateHandle(el => el.getAnimations({ subtree: true }).filter(a => a.animationName))
  try {
    const states = () => sweep.evaluate(items => items.map(a => a.pending ? 'pending' : a.playbackRate === 0 ? 'frozen' : a.playState))
    await expect.poll(states).toEqual(['running', 'running', 'running'])
    await holder.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(holder).not.toBeInViewport()
    await expect.poll(states).toEqual(['frozen', 'frozen', 'frozen'])
    const progress = () => sweep.evaluate(items => items.map(a => a.currentTime))
    const frozen = await progress()
    await holder.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(await progress(), frozen)
    await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(holder).toBeInViewport()
    await expect.poll(states).toEqual(['running', 'running', 'running'])
    await expect.poll(async () => (await progress()).every((t, i) => t > frozen[i])).toBe(true)
    const resumed = await progress()
    assert(Math.max(...resumed) - Math.min(...resumed) < 1, 'All three clips must resume on the same frame')
    // A round trip must still let a consuming stylesheet pause a CSS animation.
    const rule = await holder.page().addStyleTag({ content:
      '.eu-show-skeleton-placeholder [data-eu-skeleton-part]::after { animation-play-state: paused !important }' })
    try {
      await expect.poll(states).toEqual(['paused', 'paused', 'paused'])
    } finally { await rule.evaluate(el => el.remove()) }
    await expect.poll(states).toEqual(['running', 'running', 'running'])
    return { frozen, resumed }
  } finally { await sweep.dispose() }
}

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
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      // The first pointer entry reserves the document scrollbar gutter.
      // Measure both states with the same available page width.
      await page.mouse.move(32, 32)
      await expect(page.getByRole('scrollbar', { name: '页面滚动' })).toHaveCSS('opacity', '1')
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
      })
      await expect(holder).toHaveAttribute('aria-hidden', 'true')
      await expect(holder.locator('button, a, input, [tabindex]')).toHaveCount(0)
      assert.equal(await shape.getAttribute('aria-hidden'), 'true')
      const visibility = compact ? undefined : await checkVisibility(holder, card)
      const motion = await checkSkeletonSweep(holder, compact)
      const dimensions = locator => locator.evaluate(element => [element.offsetWidth, element.offsetHeight])
      const outline = async cover => ({ frame: await dimensions(region), cover: await dimensions(cover) })
      const waiting = await outline(shape)
      const armFade = (live = false) => region.evaluate((el, live) => {
        // Observe the state commit. A delayed transitionrun event can arrive
        // after short transitions have already left the animation list.
        el.coverTransitions = null
        const observer = new MutationObserver(() => {
          el.coverTransitions = el.getAnimations({ subtree: true })
            .filter(animation => animation.effect.target.matches('.eu-show-skeleton-item') &&
              animation.transitionProperty === 'opacity')
          // Watch both commits of a rapid reversal with the same observer.
          // Registering again from the driver can consume the remaining fade.
          if (live && el.getAttribute('aria-busy') === 'true') return
          observer.disconnect()
          el.coverEvents?.abort()
          for (const animation of el.coverTransitions) {
            animation.pause()
            animation.currentTime = Math.min(75, animation.effect.getTiming().duration / 2)
          }
        })
        observer.observe(el, { attributes: true, attributeFilter: ['aria-busy'] })
        if (live) {
          // Keep reversal on the native clock. Firefox retargets a paused,
          // manually sought transition against wall time. Stretch just this
          // test round-trip and sample the last frame before activation.
          for (const item of el.children) item.style.transitionDuration = '1800ms, 0s'
          el.querySelector('figure').style.transitionDelay = '0s, 1800ms'
          el.coverEvents = new AbortController()
          const key = () => {
            if (el.getAttribute('aria-busy') === 'true') {
              el.beforeEnter = Number(getComputedStyle(el.querySelector('figure')).opacity)
              el.coverTransitions = null
            }
          }
          for (const type of ['keydown', 'keyup', 'click']) {
            el.ownerDocument.addEventListener(type, key, { capture: true, signal: el.coverEvents.signal })
          }
        }
      }, live)
      const readFade = el => {
        if (el.coverTransitions?.length !== 2) return null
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
          beforeEnter: el.beforeEnter,
          properties: el.coverTransitions.map(animation => animation.transitionProperty) }
      }
      const fadeFrame = async (reverse = false) => {
        // Inspect opacity and geometry in the same browser turn. Another
        // round trip can miss the remaining frames on a busy renderer.
        let frame
        await expect.poll(async () => {
          frame = await region.evaluate(readFade)
          return frame?.cover ?? 1
        }).toBeLessThan(reverse ? .85 : 1)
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
      assert.equal(await holder.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.animationName).length), 0)
      let intermediate
      if (!compact) {
        intermediate = await fadeFrame()
        assert.equal(await region.locator('figure').evaluate(el => el.getAnimations()
          .find(a => a.transitionProperty === 'opacity').effect.getTiming().duration), 180)
        await settleFade()
      } else {
        assert.equal(await region.locator('figure').evaluate(el => el.getAnimations().length), 0)
      }
      const ready = await outline(region.getByRole('img'))
      assert.deepEqual(ready, waiting, 'Decoding the image must preserve the reserved geometry')
      if (!compact) await armFade(true)
      await card.getByRole('button', { name: '查看骨架' }).click()
      // Start observing the real fade while checking the accessibility tree.
      const [reverse] = await Promise.all([
        compact ? undefined : fadeFrame(true),
        expect(region).toHaveAttribute('aria-busy', 'true'),
        expect(holder).toHaveAttribute('aria-hidden', 'true'),
        expect(region.getByRole('img')).toHaveCount(0),
      ])
      if (!compact) assert.equal(reverse.startingCover, 1)
      let continued
      await card.getByRole('button', { name: '查看封面' }).press('Enter')
      if (!compact) {
        continued = await fadeFrame()
        assert(continued.beforeEnter > 0 && continued.beforeEnter <= reverse.cover)
        assert(Math.abs(continued.startingCover - continued.beforeEnter) < .03, 'Rapid reversal must start from the current opacity ' + JSON.stringify({reverse,continued}))
        await settleFade()
        await region.evaluate(el => {
          el.querySelector('figure').style.removeProperty('transition-delay')
          for (const item of el.children) item.style.removeProperty('transition-duration')
        })
      }
      await expect(region).toHaveAttribute('aria-busy', 'false')
      assert.deepEqual(await outline(region.getByRole('img')), waiting)
      if (!compact) {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await card.getByRole('button', { name: '查看骨架' }).click()
        await expect(holder).toHaveCSS('opacity', '1')
        await checkSkeletonSweep(holder, true)
      }
      report.push({ library, preference, motion, visibility, waiting, ready, intermediate, reverse, continued })
    } finally { await page.close() }
  }

  const page = await browser.newPage({ reducedMotion: 'reduce' })
  try {
    const cover = '**/little-bahama-bank-*.jpg'
    await page.route(cover, route => route.abort())
    await page.goto(base)
    const card = page.locator('[data-component=skeleton]')
    // The gallery is lazy. Start checking the failure state when it mounts.
    await card.waitFor({ state: 'attached' })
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
