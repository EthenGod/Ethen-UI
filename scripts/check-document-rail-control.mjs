import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput } from './browser-animation-sampling.mjs'

function pageRailState() {
  const root = document.documentElement
  const rail = document.querySelector('.eu-document-scrollbar')
  const header = document.querySelector('.eu-suite-header-inner')
  const body = document.querySelector('.eu-suite-main')
  const center = node => {
    const { x, width } = node.getBoundingClientRect()
    return x + width / 2
  }
  const style = getComputedStyle(rail)
  return {
    width: innerWidth, gap: parseFloat(style.getPropertyValue('--eu-doc-reveal')) * parseFloat(style.getPropertyValue('--eu-doc-rail')),
    alpha: Number(getComputedStyle(rail).opacity), hit: !rail.inert,
    body: center(body), header: center(header), headerWidth: header.getBoundingClientRect().width,
    rootWidth: root.getBoundingClientRect().width, scroll: scrollY,
    overflowX: document.body.scrollWidth > root.clientWidth + 1,
  }
}

export async function checkDocumentRailControl(browser, base) {
  const checks = []
  for (const skin of ['default', 'glass']) for (const reserve of [false, true]) {
    const p = await browser.newPage({ viewport: { width: 1019, height: 700 } })
    try {
      await p.clock.install()
      await p.goto(base + (reserve ? '?rail=reserve&mode=dark#' : '?mode=dark#') + skin)
      const shell = p.locator('.eu-suite-root')
      await expect(shell).toHaveAttribute('data-library', skin)
      const rail = p.locator('body > .eu-document-scrollbar')
      await expect(rail).toHaveCount(1)
      const state = () => p.evaluate(pageRailState)
      const fullGap = skin === 'glass' ? 10 : 12
      await p.mouse.move(160, 150)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer enters viewport` }).toBe(fullGap)
      const visible = await state()
      const cdp = await p.context().newCDPSession(p)
      await cdp.send('Animation.enable')
      // Seek a real gutter transition so this test stays independent of scheduler load.
      await cdp.send('Animation.setPlaybackRate', { playbackRate: .01 })
      await p.mouse.move(-12, 180)
      await expect.poll(async () => (await state()).hit).toBe(false)
      const exit = await p.evaluate(() => {
        const rail = document.querySelector('.eu-document-scrollbar')
        const owner = document.documentElement.dataset.euDocumentLayout === 'reserve' ? document.documentElement : rail
        const animation = owner.getAnimations().find(a => a.transitionProperty === '--eu-doc-reveal')
        if (!animation) throw new Error('No document gutter exit')
        animation.pause()
        animation.currentTime = animation.effect.getTiming().duration / 2
        return Number(getComputedStyle(rail).getPropertyValue('--eu-doc-reveal'))
      })
      const middle = await state()
      assert(exit > 0 && exit < 1)
      assert(Math.abs(middle.alpha - middle.gap / fullGap) < .001, 'handle and layout share the same progress')
      assert(Math.abs(middle.body - (middle.width - (reserve ? middle.gap : 0)) / 2) < 1, 'only reserve mode moves content during reveal')
      assert.equal(middle.rootWidth, visible.rootWidth, 'only content reserves space')
      assert.equal(middle.headerWidth, visible.headerWidth, 'the full heading preserves its width')
      assert(Math.abs(middle.header - middle.width / 2) < 1, 'the heading stays centered independently')
      await p.mouse.move(160, 150)
      await expect.poll(async () => (await state()).hit).toBe(true)
      const returning = await state()
      assert(Math.abs(returning.gap - middle.gap) < .75, 'mid-exit reentry must resume from the painted gutter')
      await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
      await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer returns during exit` }).toBe(fullGap)
      await cdp.detach()

      await p.mouse.move(170, 150) // cross child boundaries without ending viewport control
      await p.waitForTimeout(750)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer crosses a child` }).toBe(fullGap)
      await rail.focus()
      await p.mouse.move(-12, 180)
      await expect(rail).toBeFocused()
      assert.equal((await state()).gap, fullGap)
      await p.keyboard.press('PageDown')
      await expect.poll(async () => (await state()).scroll).toBeGreaterThan(50)
      // Dispatch only the focus boundary here. Pointer/wheel events above and
      // the touch gesture below use Chromium's actual input pipeline.
      await p.evaluate(() => dispatchEvent(new Event('blur')))
      await expect.poll(async () => (await state()).gap, { message: `${skin}: window loses focus` }).toBe(0)
      await p.evaluate(() => { document.activeElement?.blur(); scrollBy({ top: 70, behavior: 'instant' }) })
      assert.equal((await state()).gap, 0, 'inactive programmatic scroll leaves the rail hidden')
      const beforeWheel = (await state()).scroll
      // Input.dispatchMouseEvent sends a trusted wheel to the rendered page
      // without making it the keyboard owner or moving the pointer in.
      const inactiveInput = await p.context().newCDPSession(p)
      // Keep the JavaScript idle deadline still while the real wheel input
      // and native CSS transition run. Then advance the deadline and check
      // that the gutter hides again without regaining pointer/focus control.
      await pauseBeforeInput(p)
      let inactiveWheel
      try {
        await inactiveInput.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel', x: 160, y: 150, deltaX: 0, deltaY: 120,
        })
        await expect.poll(async () => (await state()).scroll).toBeGreaterThan(beforeWheel + 50)
        await expect.poll(async () => (await state()).gap, { message: `${skin}: wheel scrolls an inactive window` }).toBe(fullGap)
        inactiveWheel = await state()
        await p.clock.runFor(500)
        await expect.poll(async () => (await state()).gap, { message: `${skin}: inactive wheel pulse ends` }).toBe(0)
      } finally {
        await p.clock.resume()
        await inactiveInput.detach()
      }
      await p.evaluate(() => dispatchEvent(new Event('focus')))
      await p.mouse.move(160, 150)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: focus and pointer return` }).toBe(fullGap)
      const beforeExit = (await state()).scroll
      await p.mouse.wheel(0, 120)
      await expect.poll(async () => (await state()).scroll).toBeGreaterThan(beforeExit + 50)
      await p.mouse.move(-12, 180)
      await expect.poll(async () => (await state()).hit).toBe(false)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer exits after wheel scroll` }).toBe(0)
      await p.mouse.move(160, 150)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer returns after wheel exit` }).toBe(fullGap)

      const guide = p.getByRole('button', { name: '接入项目', exact: true })
      await guide.click()
      const dialog = p.getByRole('dialog')
      await expect(dialog).toBeVisible()
      await dialog.hover()
      assert.equal((await state()).gap, fullGap, 'opening and entering a portal must not collapse the document gutter')
      await p.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await p.mouse.wheel(0, 120)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: wheel resumes after portal close` }).toBe(fullGap)

      const widths = []
      for (const width of [1101, 1100, 941, 721, 720, 719, 641, 640, 320, 1019]) {
        await p.setViewportSize({ width, height: 700 })
        await p.mouse.move(150, 155)
        await expect.poll(async () => (await state()).gap, { message: `${skin}: pointer reveals gutter after resize ${width}px` }).toBe(fullGap)
        const current = await state()
        assert.equal(current.overflowX, false)
        assert(Math.abs(current.body - (width - (reserve ? fullGap : 0)) / 2) < 1)
        assert(Math.abs(current.header - width / 2) < 1)
        widths.push(width)
      }
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await p.mouse.move(-12, 180)
      await expect.poll(async () => (await state()).gap, { message: `${skin}: reduced-motion pointer exit` }).toBe(0)
      assert.equal(await p.locator('html').evaluate(el => getComputedStyle(el).transitionDuration), '0s')
      checks.push({ skin, reserve, visible, middle, returning, inactiveWheel, widths })
    } finally {
      await p.close()
    }
  }

  const p = await browser.newPage({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true })
  try {
    await p.goto(base + '?mode=dark#glass')
    await expect(p.locator('.eu-suite-root')).toHaveAttribute('data-library', 'glass')
    await expect(p.locator('body > .eu-document-scrollbar')).toHaveCount(1)
    const state = () => p.evaluate(pageRailState)
    assert.equal((await state()).gap, 0, 'a coarse pointer does not reserve space before a gesture')
    await p.evaluate(() => scrollTo({ top: 100, behavior: 'instant' }))
    await p.waitForFunction(() => scrollY >= 100)
    await p.evaluate(() => new Promise(requestAnimationFrame))
    assert.equal((await state()).gap, 0, 'programmatic focus/positioning does not claim the coarse viewport')
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    const cdp = await p.context().newCDPSession(p)
    const contact = (type, y) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: 38, y }],
    })
    async function swipe() {
      await contact('touchStart', 610)
      for (const y of [580, 520, 455, 400, 345]) await contact('touchMove', y)
      await contact('touchEnd')
      await expect.poll(async () => (await state()).scroll).toBeGreaterThan(50)
      await expect.poll(async () => (await state()).gap, { message: `touch: touch swipe reveals gutter` }).toBe(10)
      return state()
    }
    const initialTouch = await swipe()
    await expect.poll(async () => (await state()).gap, { message: `touch: initial swipe pulse ends` }).toBe(0)

    // Space establishes keyboard presence while focus remains on a page
    // control. The same real touch sequence should release that ownership.
    const control = p.getByRole('switch', { name: '无线连接', exact: true })
    await control.focus()
    const before = await control.isChecked()
    await p.keyboard.press('Space')
    assert.notEqual(await control.isChecked(), before)
    await expect.poll(async () => (await state()).gap, { message: `touch: keyboard action reveals gutter` }).toBe(10)
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    const afterKeyboard = await swipe()
    await expect.poll(async () => (await state()).gap, { message: `touch: post-keyboard swipe pulse ends` }).toBe(0)
    await expect(control).toBeFocused()
    const returnedCenter = (await state()).body
    assert(Math.abs(returnedCenter - 160) < 1)

    // An actively focused rail is a separate reason to reserve its gutter.
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    await swipe()
    const rail = p.getByRole('scrollbar', { name: '页面滚动' })
    await rail.focus()
    await p.waitForTimeout(750)
    await expect(rail).toBeFocused()
    assert.equal((await state()).gap, 10)
    checks.push({ coarseTouch: true, initialTouch, afterKeyboard, returnedCenter, focusedRailHolds: true })
  } finally {
    await p.close()
  }
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 730 }, hasTouch: true })
    try {
      await page.goto(base + '?sample&mode=dark#' + skin)
      const title = page.getByRole('textbox', { name: '封面标题' })
      await expect(page.locator('body > .eu-document-scrollbar')).toHaveCount(1)
      await title.focus()
      const gap = () => page.evaluate(() => document.documentElement.hasAttribute('data-eu-document-gap'))
      const width = await title.evaluate(e => e.offsetWidth)
      assert.equal(await gap(), false)
      for (const key of ['Home', 'Shift+End', 'Space', 'ArrowUp', 'ArrowDown']) {
        await title.press(key)
        assert.equal(await gap(), false, skin + ': editing a title must not claim the page gutter')
      }
      await expect(title).toHaveValue(' ')
      assert.equal(await title.evaluate(e => e.offsetWidth), width)
      async function pageFromEditor(key, late = false) {
        const before = await page.evaluate(() => scrollY)
        // Record the first scrolling frame in the page. A busy driver can
        // miss the whole visible interval between two polling round trips.
        await title.evaluate((node, late) => {
          node.pageRailVisible = false
          node.addEventListener('keydown', () => {
            if (late) {
              // Advance the clock after the shell has seen the trusted key.
              // Leave native scrolling, frame delivery and timers intact.
              const now = performance.now.bind(performance)
              performance.now = () => now() + 300
            }
            window.addEventListener('scroll', () => requestAnimationFrame(() => {
              const rail = document.querySelector('.eu-document-scrollbar')
              node.pageRailVisible = document.documentElement.hasAttribute('data-eu-document-gap') && rail?.inert === false
            }), { once: true })
          }, { once: true })
        }, late)
        await title.press(key)
        const offset = expect.poll(() => page.evaluate(() => scrollY))
        if (key === 'PageDown') await offset.toBeGreaterThan(before)
        else await offset.toBeLessThan(before)
        await expect.poll(() => title.evaluate(node => node.pageRailVisible),
          { message: skin + ': gutter visible on the first scroll frame after ' + key }).toBe(true)
        await expect.poll(gap).toBe(false)
      }
      await pageFromEditor('PageDown')
      await pageFromEditor('PageUp', true)
      await title.press('Tab')
      await expect.poll(gap).toBe(true)
      checks.push({ skin, editingWidth: width, paging: true, latePaging: true })
    } finally { await page.close() }
  }
  return checks
}
