import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { pauseBeforeInput, sampleAnimation, samplingRate } from './browser-animation-sampling.mjs'

// Hit the actual close control on the frame where the scrim is partially
// visible. Clicking after Playwright waits for a settled modal misses this case.
async function interruptEntrance(trigger, close, library, sheet) {
  const probe = await trigger.evaluateHandle((button, { library, sheet }) => {
    const rootSelector = library === 'glass' ? '.eu-glass-overlay' : sheet ? '.drawer__backdrop' : '.modal__backdrop'
    const shadeSelector = library === 'glass' ? '.eu-glass-shade' : rootSelector
    const events = new AbortController()
    let frame, timer, fade, notifyReady, before = null
    const ready = new Promise(resolve => { notifyReady = resolve })
    const after = []
    const stop = () => {
      events.abort()
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if (fade?.playState === 'paused') fade.play()
      notifyReady(false)
    }
    const finished = new Promise(resolve => {
      function finish(timedOut = false) {
        stop()
        resolve({ before, after, timedOut })
      }
      function sampleExit() {
        const overlay = document.querySelector(rootSelector)
        if (!overlay) { finish(); return }
        const shade = library === 'glass' ? overlay.querySelector(shadeSelector) : overlay
        if (overlay.hasAttribute('data-exiting')) after.push(Number(getComputedStyle(shade).opacity))
        frame = requestAnimationFrame(sampleExit)
      }
      function onTransition(event) {
        const shade = event.target
        if (!shade.matches(shadeSelector) || event.propertyName !== 'opacity') return
        const overlay = shade.closest(rootSelector)
        if (overlay.hasAttribute('data-exiting')) {
          if (before !== null) after.push(Number(getComputedStyle(shade).opacity))
          return
        }
        if (before !== null) return
        fade = shade.getAnimations().find(a => a.transitionProperty === 'opacity')
        if (!fade) return
        // Hold the actual partially visible shade across a paint. The test
        // then presses the real close control with a trusted keyboard event.
        fade.pause()
        fade.currentTime = fade.effect.getTiming().duration * (library === 'glass' ? .4 : .2)
        before = Number(getComputedStyle(shade).opacity)
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => { notifyReady(true); sampleExit() })
        })
      }
      button.addEventListener('click', () => {
        document.addEventListener('transitionrun', onTransition, { capture: true, signal: events.signal })
        timer = setTimeout(() => finish(true), 5000)
      }, { capture: true, once: true, signal: events.signal })
    })
    return { ready, finished, stop }
  }, { library, sheet })
  try {
    await trigger.click()
    if (await probe.evaluate(state => state.ready)) await close.press('Enter')
    return await probe.evaluate(state => state.finished)
  } finally {
    await probe.evaluate(state => state.stop()).catch(() => {})
    await probe.dispose()
  }
}

export async function checkReading({ page, baseUrl, offlineUrl, fresh, check, screenshot, traceOverlayExit,
  assertFloatingSheet, assertFocusTrapped, assertDialogFits, noOverflow }) {
  const studio = page.getByRole('region', { name: '阅读排版试用' })
  const title = studio.getByRole('textbox', { name: '文档标题' })
  const button = name => studio.getByRole('button', { name, exact: true })
  const dialog = name => page.getByRole('dialog', { name, exact: true })
  const proof = studio.getByRole('article', { name: '排版样张' })
  async function chooseLast(scope, label, library) {
    const picker = library === 'glass' ? scope.getByRole('combobox', { name: label })
      : scope.getByRole('button', { name: new RegExp(label) })
    await picker.focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
  }
  await check('default-popups-close-before-first-paint', async () => {
    const touch = await page.context().browser().newContext({ hasTouch: true, viewport: { width: 320, height: 700 } })
    try {
      const mobile = await touch.newPage()
      await mobile.clock.install()
      await mobile.goto(baseUrl + '#default')
      async function closeBeforeReveal(trigger, popup, key) {
        await trigger.focus()
        // Hold the two frames React Aria uses to place a touch popup. Send
        // real keys inside that interval, then let focus restoration run.
        await pauseBeforeInput(mobile)
        await mobile.keyboard.press('Space')
        assert.equal(await popup.evaluate(node => getComputedStyle(node).opacity), '0')
        if (key === 'Enter') await mobile.keyboard.press('End')
        await mobile.keyboard.press(key)
        await mobile.clock.resume()
        await expect(popup).toHaveCount(0)
        await expect(trigger).toBeFocused()
      }
      const picker = mobile.locator('[data-component="select"] .select__trigger')
      const popup = mobile.locator('.select__popover')
      for (const key of ['Escape', 'Enter']) {
        await closeBeforeReveal(picker, popup, key)
        await expect(picker).toHaveAttribute('aria-expanded', 'false')
        await expect(picker).toHaveText(key === 'Enter' ? '蔷薇粉' : '远山蓝')
      }
      await picker.press('Space')
      await expect(popup).toHaveCSS('opacity', '1')
      const selected = popup.getByRole('option', { selected: true })
      await expect(selected).toHaveAccessibleName('蔷薇粉')
      await expect(popup.locator('[data-slot="list-box-item-indicator"]')).toHaveCount(0)
      assert((await selected.boundingBox()).height >= 44, 'Touch options need a full hit target')
      await mobile.keyboard.press('Home')
      await expect(popup.getByRole('option').first()).toBeFocused()
      await expect(selected).toHaveAccessibleName('蔷薇粉')
      await mobile.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(picker).toBeFocused()
      const trigger = mobile.getByRole('button', { name: '点开浮层', exact: true })
      await closeBeforeReveal(trigger, mobile.locator('.popover'), 'Escape')
    } finally { await touch.close() }
  })
  await check('reading-glass-interrupted-return-focus', async () => {
    await fresh(1000, 800, baseUrl + '#glass')
    const layout = button('版面设置')
    const preview = button('阅读预览')
    const sheet = dialog('版面设置')
    // Exercise an ordinary pointer close before interrupting the next entrance.
    await layout.click()
    await sheet.getByRole('button', { name: '关闭版面设置' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(layout).toBeFocused()

    for (const after of ['opener', 'title', 'reopen']) {
      // Act on the mounted close button and on the actual removal of that panel.
      // Even a machine that skips an opacity sample can exercise both boundaries.
      const probe = await page.evaluateHandle(after => ({ result: new Promise(resolve => {
        let overlay
        let entering = false
        const observer = new MutationObserver(() => {
          if (!overlay) {
            const close = document.querySelector('.eu-glass-overlay button[aria-label="关闭版面设置"]')
            if (!close) return
            overlay = close.closest('.eu-glass-overlay')
            entering = overlay.hasAttribute('data-entering')
            close.focus({ preventScroll: true })
            close.click()
          } else if (!overlay.isConnected) {
            observer.disconnect()
            clearTimeout(timeout)
            if (after === 'title') document.querySelector('.eu-reading-controls input').focus({ preventScroll: true })
            if (after === 'reopen') {
              const button = document.querySelector('[data-gallery-focus="reading-preview"]')
              button.focus({ preventScroll: true })
              button.click()
            }
            resolve(entering)
          }
        })
        const timeout = setTimeout(() => { observer.disconnect(); resolve(false) }, 5000)
        observer.observe(document.body, { childList: true, subtree: true })
      }) }), after)
      try {
        await layout.click()
        assert(await probe.evaluate(state => state.result), 'The close must interrupt a mounted, entering sheet')
      } finally { await probe.dispose() }
      await expect(sheet).toHaveCount(0)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      if (after === 'reopen') {
        const modal = dialog('阅读预览')
        await expect.poll(() => modal.evaluate(node => node.contains(document.activeElement))).toBe(true)
        await page.keyboard.press('Escape')
        await expect(modal).toHaveCount(0)
        await expect(preview).toBeFocused()
      } else {
        await expect(after === 'title' ? title : layout).toBeFocused()
      }
    }
    for (const name of ['阅读预览', '版面设置']) {
      await button(name).press('Space')
      await dialog(name).waitFor({ state: 'attached' })
      await page.keyboard.press('Escape')
      await expect(dialog(name)).toHaveCount(0)
      await expect(button(name)).toBeFocused()
    }
    return { pointer: ['opener', 'title', 'reopen'], keyboard: ['阅读预览', '版面设置'] }
  })
  await check('glass-virtual-entry-focus-during-unrelated-transition', async () => {
    await fresh(1000, 800, baseUrl + '#glass')
    // Keep a real page transition active while an assistive-technology style
    // click opens an external and a built-in trigger. It must not own modal focus.
    const background = await page.evaluateHandle(() => new Promise(resolve => {
      const element = document.createElement('span')
      element.setAttribute('aria-hidden', 'true')
      element.style.cssText = 'position:fixed;left:-10px;width:1px;height:1px;pointer-events:none;transition:opacity 30s linear'
      document.body.append(element)
      getComputedStyle(element).opacity
      element.addEventListener('transitionrun', () => resolve(element), { once: true })
      element.style.opacity = '.3'
    }))
    try {
      for (const name of ['阅读预览', '新建项目']) {
        const trigger = page.getByRole('button', { name, exact: true })
        await trigger.scrollIntoViewIfNeeded()
        await trigger.evaluate(node => { node.focus({ preventScroll: true }); node.click() })
        const layer = dialog(name)
        await expect.poll(() => layer.evaluate(node => node.contains(document.activeElement))).toBe(true)
        // React Aria may re-announce the dialog after 500ms for VoiceOver.
        await page.waitForTimeout(600)
        assert(await layer.evaluate(node => node.contains(document.activeElement)), 'The open dialog retained focus')
        assert(await background.evaluate(node => node.getAnimations().some(a => a.playState === 'running')))
        await page.keyboard.press('Escape')
        await expect(layer).toHaveCount(0)
        await expect(trigger).toBeFocused()
      }
    } finally {
      await background.evaluate(node => node.remove())
      await background.dispose()
    }
  })
  await check('glass-reading-spread-carries-content', async () => {
    await fresh(1226, 1200, baseUrl + '#glass')
    await title.waitFor()
    const spread = studio.locator('.eu-reading-spread')
    const geometry = () => spread.evaluate(host =>
      [host, ...host.querySelectorAll('.eu-suite-material-layer, legend, input, select, button, img, h3')].map(el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y, width, height }
      }))
    const before = await geometry()
    const image = spread.locator('img')
    await expect(image).toHaveAttribute('draggable', 'false')
    const photo = await image.boundingBox()
    const origins = [
      { x: before[0].x + before[0].width * .35, y: before[0].y + 4 },
      { x: photo.x + photo.width / 2, y: photo.y + photo.height / 2 },
    ]
    const lens = spread.locator(':scope > .eu-suite-material-layer')
    await expect(spread).toHaveCSS('border-top-width', '0px')
    await expect(lens).toHaveCSS('border-top-width', '0px')
    for (const origin of origins) {
      await page.mouse.move(origin.x, origin.y)
      await page.mouse.down()
      try {
        await page.mouse.move(origin.x + 90, origin.y + 45, { steps: 3 })
        await expect(spread).toHaveAttribute('data-dk-glass-dragging', '')
        // Pointer capture marks a drag before its spring paints. Compare every
        // child on the first sampled frame that actually shows displacement.
        const base = before[0]
        let held
        await expect.poll(async () => {
          held = await geometry()
          const frame = held[0]
          // Press scale can shift the top-left corner against the pull.
          // Track the center to measure the sheet's actual translation.
          return Math.hypot(frame.x + frame.width / 2 - base.x - base.width / 2,
            frame.y + frame.height / 2 - base.y - base.height / 2)
        }, { message: 'The surface center must move under a pull' }).toBeGreaterThan(1)
        const frame = held[0]
        for (const [i, child] of held.entries()) {
          const x = frame.x + (before[i].x - base.x) * frame.width / base.width
          const y = frame.y + (before[i].y - base.y) * frame.height / base.height
          assert(Math.abs(child.x - x) < .2 && Math.abs(child.y - y) < .2, 'A layer detached from the reading surface')
        }
      } finally { await page.mouse.up() }
      await expect(spread).not.toHaveAttribute('data-dk-glass-motion', '')
      assert(await page.evaluate(() => getSelection().isCollapsed), 'Dragging the reading surface must not select its contents')
      const restored = await geometry()
      assert(restored.every((rect, i) => Math.abs(rect.x - before[i].x) < .1 && Math.abs(rect.y - before[i].y) < .1))
    }
  })
  await check('glass-offline-surface-optics', async () => {
    await fresh(1100, 820, offlineUrl + '#glass')
    const selectors = [
      '.eu-reading-controls .dk-button[data-variant="outline"]',
      '.eu-reading-spread > .eu-suite-material-layer',
      '.eu-suite-card > .eu-suite-material-layer',
      '.eu-suite-header .eu-suite-material-layer',
    ]
    await page.waitForFunction(selectors => selectors.every(selector =>
      document.querySelector(selector)?.style.getPropertyValue('--dk-glass-optics')), selectors)
    const [control, ...surfaces] = await page.evaluate(selectors => selectors.map(selector => {
      const element = document.querySelector(selector)
      const id = element.style.getPropertyValue('--dk-glass-optics').match(/#([^")]+)/)[1]
      const filter = document.getElementById(id)
      const map = filter.querySelector('feDisplacementMap')
      const response = filter.querySelector('feComponentTransfer[result="environmentLight"], feComponentTransfer[result="lightScatter"]')
      return {
        selector, images: filter.querySelectorAll('feImage').length, scale: Number(map.getAttribute('scale')),
        response: [...response.children].map(channel =>
          ['type', 'amplitude', 'exponent', 'offset', 'slope'].map(name => channel.getAttribute(name))),
      }
    }), selectors)
    assert(control.scale > 0 && control.images === 1, 'The original glass control must refract its backdrop')
    for (const surface of surfaces) {
      assert(surface.scale > 0 && surface.images === 9, surface.selector + ' lost its nine-slice refraction')
      assert.deepEqual(surface.response, control.response, surface.selector + ' must return the same light as the controls')
    }
    return { control, surfaces }
  })
  for (const library of ['default', 'glass']) {
    await check('reading-' + library + '-layout-and-guide-scroll', async () => {
      await fresh(1440, 900, baseUrl + '#' + library)
      await title.waitFor()
      const layouts = []
      const section = page.locator('#components')
      const skip = page.getByRole('link', { name: '跳到组件展示' })
      const skipGap = () => section.evaluate(node => node.getBoundingClientRect().top - document.querySelector('.eu-suite-header').getBoundingClientRect().bottom)
      async function followSkip() {
        await skip.focus()
        await skip.press('Enter')
        await expect(section).toBeFocused()
        assert.equal(new URL(page.url()).hash, '#' + library)
      }
      await followSkip()
      // With ordinary motion the viewport travels after focus has already moved.
      await expect.poll(async () => Math.abs(await skipGap() - 14), { message: 'Smooth skip must land 8–20px below the header' }).toBeLessThanOrEqual(6)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.emulateMedia({ reducedMotion: 'reduce' })
      for (const width of [1440, 800, 650, 390, 320]) {
        await page.setViewportSize({ width, height: 700 })
        const layout = await page.evaluate(() => {
          const header = document.querySelector('.eu-suite-header-inner').getBoundingClientRect()
          const nav = document.querySelector('.eu-suite-libraries')
          const track = nav.querySelector('.toggle-button-group, .dk-segments').getBoundingClientRect()
          const actions = [...document.querySelectorAll('.eu-reading-actions button')].map(button => {
            const { top, width, height } = button.getBoundingClientRect()
            const text = document.createTreeWalker(button, NodeFilter.SHOW_TEXT).nextNode()
            const range = document.createRange()
            range.selectNodeContents(text)
            return { top, width, height, lines: range.getClientRects().length }
          })
          return { centerOffset: (track.left + track.right - header.left - header.right) / 2,
            unusedTrackWidth: nav.clientWidth - track.width, actions }
        })
        assert(Math.abs(layout.centerOffset) <= 1, 'Style switch is off center at ' + width)
        if (width <= 720) assert(Math.abs(layout.unusedTrackWidth) <= 1, 'Style switch leaves an empty track at ' + width)
        if ([800, 390, 320].includes(width)) {
          const [first, second] = layout.actions
          assert(Math.abs(first.top - second.top) <= 1 && Math.abs(first.width - second.width) <= 1, 'Reading actions are misaligned at ' + width)
          assert(layout.actions.every(action => action.height >= 44 && action.lines === 1), 'Reading actions wrap or shrink at ' + width)
        }
        await followSkip()
        const gap = await skipGap()
        assert(gap >= 8 && gap <= 20, 'Skip link left a gap of ' + gap + 'px at ' + width)
        layouts.push({ width, centerOffset: layout.centerOffset, skipGap: gap })
      }

      // Activate the real skip link during a header reflow, before its resize notification.
      const reflowGap = await skip.evaluate(link => {
        const header = document.querySelector('.eu-suite-header')
        const target = document.querySelector('#components')
        window.scrollTo({ top: 0, behavior: 'instant' })
        const previous = header.style.minHeight
        header.style.minHeight = header.offsetHeight + 40 + 'px'
        try {
          link.click()
          return target.getBoundingClientRect().top - header.getBoundingClientRect().bottom
        } finally {
          header.style.minHeight = previous
        }
      })
      assert(reflowGap >= 8 && reflowGap <= 20, 'Skip link used the previous header height: ' + reflowGap)

      const guideButton = page.getByRole('button', { name: '接入项目' })
      const guide = page.getByRole('dialog')
      const guides = []
      for (const size of [{ width: 320, height: 700 }, { width: 320, height: 568 }, { width: 640, height: 340 }]) {
        await page.setViewportSize(size)
        await guideButton.click()
        await expect(guide).toBeVisible()
        const bounds = await guide.evaluate(node => {
          const overlay = node.closest('.modal__backdrop, .eu-glass-overlay').getBoundingClientRect()
          const surface = (node.closest('.dk-dialog') ?? node).getBoundingClientRect()
          const install = node.querySelector('.eu-suite-install pre')
          return { left: surface.left - overlay.left, right: overlay.right - surface.right, overflow: install.scrollWidth - install.clientWidth }
        })
        assert(bounds.left >= 11 && bounds.right >= 11, 'Guide lost its side gutters')
        assert(bounds.overflow <= 1, 'Install command is clipped')
        const body = guide.locator('.modal__body, .dk-dialog-body')
        const { bodyHeight, columnWidth } = await body.evaluate(node => ({
          bodyHeight: node.clientHeight,
          columnWidth: node.querySelector(':scope > .eu-scroll-content').getBoundingClientRect().width,
        }))
        assert(bodyHeight >= size.height / 2, 'Guide chrome leaves less than half the viewport for content')
        if (size.height === 700) {
          const code = guide.locator('pre.eu-suite-code')
          const point = await code.evaluate(el => {
            const rect = el.getBoundingClientRect()
            const bounds = el.closest('.eu-scroll-body').getBoundingClientRect()
            const x = rect.left + rect.width / 2
            const y = (Math.max(rect.top, bounds.top) + Math.min(rect.bottom, bounds.bottom)) / 2
            return { x, y, hit: el.contains(document.elementFromPoint(x, y)),
              inline: el.scrollWidth - el.clientWidth, block: el.scrollHeight - el.clientHeight }
          })
          assert(point.hit && point.inline > 0 && point.block <= 1, 'Exercise a horizontal-only code viewport')
          const originalY = await page.evaluate(() => scrollY)
          const start = await body.evaluate(el => el.scrollTop)
          await page.mouse.move(point.x, point.y)
          await page.mouse.wheel(0, 160)
          await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(start)
          assert.equal(await page.evaluate(() => scrollY), originalY)
        }
        const footer = guide.getByRole('link', { name: 'AI 接入规范' })
        await guide.getByRole('heading', { name: '安装', exact: true }).hover()
        await page.mouse.wheel(0, 1600)
        await expect(footer).toBeInViewport({ ratio: 1 })
        const rail = guide.locator('.eu-scroll-body > .eu-scrollbar[data-orientation="vertical"]')
        await rail.hover()
        await expect(rail).toHaveCSS('opacity', '1')
        const gap = await rail.evaluate((bar, width) => {
          const column = bar.parentElement.querySelector(':scope > .eu-scroll-viewport > .eu-scroll-content').getBoundingClientRect()
          const track = bar.getBoundingClientRect()
          return { drift: Math.abs(column.width - width), clearance: track.left - column.right }
        }, columnWidth)
        assert(gap.drift < .5 && gap.clearance >= -.5, 'Guide rail displaced or covered text')
        await page.keyboard.press('Escape')
        await expect(guide).toHaveCount(0)
        await expect(guideButton).toBeFocused()
        guides.push({ ...size, ...bounds, bodyHeight })
      }
      return { layouts, reflowGap, guides }
    })
    await check('reading-' + library + '-form-keyboard-save-cancel', async () => {
      await fresh(1440, 920, baseUrl + '#' + library)
      await title.waitFor()
      await proof.locator('img').evaluate(image => image.decode())
      const initialAssets = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter(entry => new URL(entry.name, location.href).pathname.endsWith('.js'))
        .map(entry => ({ name: new URL(entry.name, location.href).pathname.split('/').at(-1), bytes: entry.encodedBodySize })))
      if (library === 'default') assert(!initialAssets.some(asset => /glass[-.]/.test(asset.name)), 'Default gallery loaded a glass chunk')
      assert(!initialAssets.some(asset => asset.name.startsWith('content-transition-')), 'The reading form loads without the optional motion demo')
      await screenshot('reading-' + library + '-desktop.png')
      if (library === 'default') {
        const before = await title.boundingBox()
        await title.focus()
        await expect.poll(() => title.evaluate(node => {
          const style = getComputedStyle(node)
          return style.boxShadow.includes(style.borderColor + ' 0px 0px 0px 1px')
        })).toBe(true)
        const focused = await title.boundingBox()
        assert.equal(focused.width, before.width)
        assert.equal(focused.height, before.height)
      }
      const actionTop = () => button('阅读预览').evaluate(el => el.getBoundingClientRect().top + scrollY)
      const initialTop = await actionTop()
      await title.fill(' ')
      await expect(title).toHaveAttribute('aria-invalid', 'true')
      await expect(button('阅读预览')).toBeDisabled()
      assert(Math.abs((await actionTop()) - initialTop) <= 1, 'Editing the title must keep the reading actions in place')
      await title.fill('海岸图志')
      await chooseLast(studio, '正文字号', library)
      await expect(proof.locator('.eu-reading-text > div')).toHaveCSS('font-size', '20px')
      const ink = await proof.locator('.eu-reading-text').evaluate(el => getComputedStyle(el).color)
      const original = page.locator('.eu-reading-spread > .eu-reading-proof')
      const backgroundOpacity = () => original.evaluate(el => Number(getComputedStyle(el).opacity))
      await button('版面设置').click()
      const sheet = dialog('版面设置')
      await assertFocusTrapped(sheet)
      await expect(sheet.locator('.eu-reading-text')).toHaveCSS('color', ink)
      await expect.poll(backgroundOpacity).toBeLessThan(.7)
      await chooseLast(sheet, '正文行距', library)
      await sheet.getByRole('switch', { name: '显示图片署名' }).press('Space')
      await sheet.getByRole('button', { name: '取消', exact: true }).click()
      await expect(proof.locator('figcaption')).toBeVisible()
      await expect(button('版面设置')).toBeFocused()
      await button('版面设置').click()
      await expect(sheet.getByRole('switch', { name: '显示图片署名' })).toBeChecked()
      await chooseLast(sheet, '正文行距', library)
      await sheet.getByText('显示图片署名', { exact: true }).click()
      await sheet.getByRole('button', { name: '应用排版' }).click()
      await expect(proof.locator('figcaption')).toHaveAttribute('aria-hidden', 'true')
      await expect(proof.locator('figcaption')).toBeHidden()
      await expect(studio.getByRole('status')).toContainText('宽松行距')
      await expect(button('版面设置')).toBeFocused()
      await button('阅读预览').click()
      const preview = dialog('阅读预览')
      const previewTitle = preview.getByRole('heading', { name: '阅读预览', exact: true })
      const documentTitle = preview.getByRole('heading', { name: '海岸图志', exact: true })
      await expect(previewTitle).toHaveCSS('font-size', '26px')
      await expect(previewTitle).toHaveCSS('margin-block-end', '8px')
      await expect(documentTitle).toBeVisible()
      await expect(documentTitle).toHaveCSS('margin-block-end', '14px')
      await expect(preview.locator('.eu-reading-text > div')).toHaveCSS('font-size', '20px')
      await expect(preview.locator('.eu-reading-text')).toHaveCSS('color', ink)
      await expect(preview.locator('.eu-reading-proof')).toHaveCSS('opacity', '1')
      await expect.poll(backgroundOpacity).toBeLessThan(.5)
      await preview.getByRole('button', { name: '关闭阅读预览' }).click()
      await expect(button('阅读预览')).toBeFocused()
      await expect(original).toHaveCSS('opacity', '1')
      const demo = page.locator(`[data-component="${library === 'glass' ? 'glass-fields' : 'fields'}"]`)
      const draft = demo.getByRole('textbox', { name: '项目名称' })
      await draft.fill('影集草稿')
      await title.fill('海岸图志 · 再版')
      await expect(original.locator('h3')).toHaveText('海岸图志 · 再版')
      await expect(draft).toHaveValue('影集草稿')
      await title.fill('海岸图志')
      const other = library === 'glass' ? '默认风格' : '液态玻璃'
      await page.getByRole('navigation', { name: '组件库风格' }).getByText(other, { exact: true }).click()
      await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', library === 'default' ? 'glass' : 'default')
      await expect(title).toHaveValue('海岸图志')
      await expect(proof.locator('.eu-reading-text > div')).toHaveCSS('line-height', '40px')
      return { initialAssets }
    })
    await check('reading-' + library + '-narrow-exit-and-reopen', async () => {
      await fresh(320, 700, baseUrl + '#' + library)
      await title.waitFor()
      await expect(button('阅读预览')).toBeInViewport({ ratio: 1 })
      await expect(button('版面设置')).toBeInViewport({ ratio: 1 })
      await noOverflow()
      await screenshot('reading-' + library + '-320.png')
      const evidence = []
      for (const [name, sheet] of [['阅读预览', false], ['版面设置', true]]) {
        const trigger = button(name)
        const surface = dialog(name)
        const result = await traceOverlayExit({ trigger, dialog: surface, kind: library, drawer: sheet, close: () => page.keyboard.press('Escape') })
        evidence.push({ panel: name, exitFrames: result.observedExitFrames })
        await trigger.click()
        if (sheet && library === 'glass') await assertFloatingSheet(surface.locator('..'))
        else await assertDialogFits(surface)
        await page.keyboard.press('Escape')
        await trigger.click()
        await expect(surface).toHaveCount(1)
        await surface.getByRole('button', { name: '关闭' + name, exact: true }).click()
        await expect(surface).toHaveCount(0)
        await expect(trigger).toBeFocused()
      }
      return { width: 320, panels: evidence }
    })
    await check('reading-' + library + '-escape-before-first-paint', async () => {
      await fresh(390, 844, baseUrl + '#' + library)
      await title.fill('即时关闭校样')
      const panels = []
      for (const name of ['阅读预览', '版面设置']) {
        const trigger = button(name)
        // Deliver Escape to the actual focus owner in the first commit, even
        // when React Aria is still waiting to reveal a keyboard-sized viewport.
        const firstCommit = await page.evaluateHandle(() => ({ result: new Promise(resolve => {
          const observer = new MutationObserver(() => {
            const panel = document.querySelector('[role="dialog"]')
            if (!panel) return
            observer.disconnect()
            clearTimeout(timeout)
            const target = document.activeElement
            const focusInPanel = panel.contains(target)
            target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
            resolve({ focusInPanel })
          })
          const timeout = setTimeout(() => { observer.disconnect(); resolve({ focusInPanel: false }) }, 3000)
          observer.observe(document.body, { childList: true, subtree: true })
        }) }))
        try {
          await trigger.click()
          const result = await firstCommit.evaluate(state => state.result)
          assert(result.focusInPanel, 'Escape should reach the focused overlay')
          await expect(dialog(name)).toHaveCount(0)
          await expect(trigger).toBeFocused()
          panels.push(name)
        } finally { await firstCommit.dispose() }
      }
      return { width: 390, panels }
    })
    await check('reading-' + library + '-dismiss-during-entrance', async () => {
      await fresh(1000, 800, baseUrl + '#' + library)
      await title.waitFor()
      const panels = []
      for (const [name, sheet] of [['阅读预览', false], ['版面设置', true]]) {
        const trigger = button(name)
        const surface = dialog(name)
        await trigger.click()
        await surface.getByRole('button', { name: '关闭' + name }).click()
        await expect(surface).toHaveCount(0)
        await expect(trigger).toBeFocused()
        const close = surface.getByRole('button', { name: '关闭' + name })
        const trace = await sampleAnimation(page, () => interruptEntrance(trigger, close, library, sheet))
        await expect(surface).toHaveCount(0)
        assert(trace.before !== null && trace.after.length > 0 && !trace.timedOut, 'Did not sample an interrupted entry: ' + JSON.stringify(trace))
        assert(trace.before > .38 && trace.before < .78, 'Close during a visibly partial entry: ' + JSON.stringify(trace))
        const rise = Math.max(0, Math.max(...trace.after) - trace.before)
        assert(rise < .12, 'Shade jumped brighter at reversal: ' + JSON.stringify(trace))
        await expect(trigger).toBeFocused()
        panels.push({ name, clockRate: samplingRate, before: trace.before, maximumRise: rise, observedExitFrames: trace.after.length })
      }
      return { panels }
    })
    await check('reading-' + library + '-reduced-dark-offline', async () => {
      const requests = []
      const record = req => { if (/^https?:/.test(req.url())) requests.push(req.url()) }
      page.on('request', record)
      try {
        await fresh(390, 844, offlineUrl + '#' + library)
        await title.waitFor()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.getByRole('button', { name: '切换深色模式' }).click()
        await button('版面设置').click()
        const sheet = dialog('版面设置')
        await expect(sheet).toBeVisible()
        await expect(page.locator('.eu-reading-spread > .eu-reading-proof')).toHaveCSS('transition-property', 'none')
        await expect.poll(() => sheet.evaluate(node => node.closest('.eu-glass-overlay, .drawer__backdrop')
          .getAnimations({ subtree: true }).filter(a => a.playState === 'running').length)).toBe(0)
        await screenshot('reading-' + library + '-390-sheet.png')
        await sheet.getByRole('button', { name: '应用排版' }).click()
        await expect(button('版面设置')).toBeFocused()
        await noOverflow()
        assert.deepEqual(requests, [])
        return { width: 390, reducedMotion: true, externalRequests: requests.length }
      } finally { page.off('request', record) }
    })
  }
}
