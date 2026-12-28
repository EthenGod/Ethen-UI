import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'

// During a tab change the outgoing panel may still be mounted. Compare
// only siblings within the active list, including on the first screen.
export async function checkGlassRows(settings, panel) {
  for (const [list, gap] of [
    [settings.locator('.eu-lg-settings'), '8px'],
    [panel.locator('.eu-show-tab-files'), '18px'],
  ]) {
    await expect(list).toHaveCSS('row-gap', gap)
    assert(await list.evaluate(el => {
      const items = [...el.children]
      return items.length >= 2 && items.every((item, i) => {
        const style = getComputedStyle(item)
        return style.borderTopWidth === '0px' && style.borderBottomWidth === '0px' &&
          getComputedStyle(item, '::before').content === 'none' &&
          (!i || item.getBoundingClientRect().top > items[i - 1].getBoundingClientRect().bottom)
      })
    }), 'Expected spaced, divider-free glass rows in ' + list)
  }
}

// Exercise the public gallery, including the shared portal when both stylesheets load.
export async function checkEssentials(browser, base, skin, touch = false) {
  const glass = skin === 'glass'
  const page = await browser.newPage({ viewport: touch ? { width: 320, height: 640 } : { width: 1189, height: 950 },
    hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const card = name => page.locator('[data-component="' + (glass ? 'glass-' : '') + name + '"]')
  const press = el => touch ? el.tap() : el.click()
  const center = el => el.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const button = (scope, name) => scope.getByRole('button', { name, exact: true })
  async function withinViewport(el) {
    const box = await el.boundingBox()
    const { width, height } = page.viewportSize()
    assert(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1, JSON.stringify(box))
  }
  try {
    await page.goto(base + '?mode=' + (touch ? 'light' : 'dark') + '#' + skin, { timeout: 20000 })
    const field = card('notes').getByRole('textbox', { name: '照片说明' })
    await field.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await center(field)
    await expect(field).not.toHaveAttribute('maxlength')
    const meter = card('notes').locator('.eu-textarea-meter')
    const grip = card('notes').locator('.eu-textarea-grip')
    const rail = card('notes').locator('.eu-textarea-rail')
    const lens = glass && !touch && await page.evaluate(() =>
      CSS.supports('backdrop-filter', 'url("#probe")') && matchMedia('(prefers-reduced-transparency: no-preference)').matches)
    if (!touch) {
      // The 17 ideographs and punctuation need 238px at the default type size.
      // Ask the actual editing control where its first visual line ends.
      await field.focus()
      await field.press('Control+Home')
      await field.press('End')
      assert(await field.evaluate(node => node.selectionStart === node.textLength))
      await field.blur()
    }
    if (lens) {
      const frame = card('notes').locator('.eu-textarea-frame')
      await expect(meter).toHaveCSS('backdrop-filter', /dk-rim-/)
      await expect(frame).toHaveCSS('backdrop-filter', /dk-rim-/)
      await expect(card('notes').locator('.eu-row-check > span')).toHaveCSS('backdrop-filter', /dk-rim-/)
      await field.hover()
      await page.mouse.down()
      await expect(frame).toHaveAttribute('data-dk-glass-contact')
      await expect(field).not.toHaveAttribute('data-dk-glass-motion')
      await page.mouse.up()
      await expect(frame).not.toHaveAttribute('data-dk-glass-motion')
      await field.blur()
    }
    // Observe an actual line break, even if its short animation finishes
    // before the next Playwright command. No write to the native value.
    const wrap = await field.evaluate(async node => {
      const frame = node.parentElement
      const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await paint()
      let animated = false
      const observer = new MutationObserver(() => {
        if (frame.querySelector('.eu-textarea-flow .eu-reflow-in')) animated = true
      })
      observer.observe(frame, { subtree: true, childList: true })
      node.setSelectionRange(4, 4)
      node.style.width = '155px'
      await paint()
      node.style.removeProperty('width')
      await paint()
      observer.disconnect()
      return [animated, node.selectionStart, node.selectionEnd, !!(CSS.highlights && window.Highlight && Intl.Segmenter)]
    })
    assert.deepEqual(wrap.slice(0, 3), [!touch && wrap[3], 4, 4])
    await expect(card('notes').locator('.eu-textarea-flow')).toHaveCount(0)
    if (!touch && wrap[3]) {
      // A widening field can give the outgoing line to a new paragraph.
      // Freeze the handoff before the incoming fragment is removed.
      await field.fill('甲'.repeat(15) + '\n乙乙乙')
      const placement = await field.evaluate(async node => {
        const paint = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const frame = node.parentElement
        node.setSelectionRange(0, 0)
        node.scrollTop = 0
        frame.style.scale = '1.6'
        node.style.width = '225px'
        await paint()
        for (const move of frame.getAnimations({ subtree: true })) if (move.id.startsWith('eu-responsive-text')) move.finish()
        await paint()
        const observer = new MutationObserver(() => {
          for (const move of frame.getAnimations({ subtree: true })) {
            if (!move.id.startsWith('eu-responsive-text')) continue
            move.pause()
            move.currentTime = move.id.endsWith('-out') ? 0 : move.effect.getComputedTiming().endTime
          }
        })
        observer.observe(frame, { subtree: true, childList: true })
        node.style.width = '255px'
        await paint()
        observer.disconnect()
        const [caption, next] = frame.querySelectorAll('.eu-textarea-flow > span > span')
        const entering = caption.querySelector('.eu-reflow-in')
        const source = caption.querySelector('.eu-reflow-text').firstChild
        const range = document.createRange()
        range.setStart(source, source.length - entering.dataset.copy.length)
        range.setEnd(source, source.length)
        const ink = entering.getBoundingClientRect(), target = range.getBoundingClientRect()
        const overlap = Array.from(caption.querySelectorAll('.eu-reflow-out')).some(copy =>
          copy.getBoundingClientRect().bottom > next.getBoundingClientRect().top + 1)
        for (const move of frame.getAnimations({ subtree: true })) if (move.id.startsWith('eu-responsive-text')) move.finish()
        frame.style.removeProperty('scale')
        node.style.removeProperty('width')
        return { overlap, drift: Math.max(Math.abs(ink.x - target.x), Math.abs(ink.width - target.width)) }
      })
      assert(!placement.overlap && placement.drift < 2, JSON.stringify(placement))
      await field.fill('午后退潮，浅滩露出一条白色的沙脊。')
      await field.blur()
    }
    if (!touch) {
      await page.mouse.move(2, 2)
      await expect(grip).toHaveCSS('opacity', '0')
      await expect(grip.locator('path')).toHaveCSS('stroke-width', '2.4px')
      await grip.hover()
      await expect(grip).toHaveCSS('opacity', '1')
      await expect(grip.locator('path')).toHaveCSS('stroke-width', '3px')
      await expect(grip.locator('svg')).not.toHaveCSS('transform', 'none')
      const original = await field.boundingBox()
      // Disabling a field mid-gesture must cancel the captured resize.
      await page.mouse.down()
      await field.evaluate(n => { n.disabled = true })
      await page.mouse.move(original.x + original.width - 35, original.y + original.height + 20)
      await page.mouse.up()
      await expect(grip).not.toHaveAttribute('data-dragging')
      await field.evaluate(n => { n.disabled = false })
      const cancelled = await field.boundingBox()
      assert.deepEqual([cancelled.width, cancelled.height], [original.width, original.height])
      for (const [name, cursor] of [['自由调整', 'nwse-resize'], ['仅调高度', 'ns-resize'], ['仅调宽度', 'ew-resize']]) {
        await expect(grip).toHaveCSS('cursor', cursor)
        await grip.hover()
        await page.mouse.down()
        await page.mouse.move(original.x + original.width - 35, original.y + original.height + 20, { steps: 8 })
        await page.mouse.up()
        const resized = await field.boundingBox()
        assert.equal(resized.height > original.height + 20, name !== '仅调宽度')
        assert.equal(resized.width < original.width - 15, name !== '仅调高度')
        await grip.dblclick()
        await expect.poll(async () => {
          const box = await field.boundingBox()
          return [box.width, box.height]
        }).toEqual([original.width, original.height])
        await press(button(card('notes'), name))
      }
      await expect(grip).toHaveCount(0)
      await press(button(card('notes'), '固定尺寸'))
      await page.mouse.move(2, 2)
    }
    await expect(field).toHaveAccessibleDescription('还可输入 63 个字')
    const digits = meter.locator('.eu-meter-digits')
    await expect(digits).toHaveText('63')
    await press(button(card('notes'), '始终提示'))
    await expect(meter).toHaveCSS('opacity', '0')
    await field.fill('岸'.repeat(72))
    await expect(meter).toHaveAttribute('data-state', 'low')
    await expect(meter).toHaveCSS('opacity', '1')
    await press(button(card('notes'), '临近上限提示'))
    await field.fill('岸'.repeat(80))
    await expect(meter).toHaveAttribute('data-state', 'full')
    await expect(field).toHaveAccessibleDescription('还可输入 0 个字')
    await field.press('End')
    await page.keyboard.insertText('海')
    await expect(field).toHaveValue('岸'.repeat(80) + '海')
    await expect(field).toHaveAccessibleDescription('已超出 1 个字')
    await expect(digits).toHaveText('1')
    const origin = await meter.boundingBox()
    const value = await digits.boundingBox()
    assert(Math.abs(origin.x + origin.width / 2 - value.x - value.width / 2) < 1)
    assert(Math.abs(origin.y + origin.height / 2 - value.y - value.height / 2) < 1)
    // A light trailing 7 used to pull the outside edge past the ring center.
    await field.fill('岸'.repeat(147))
    await expect(field).toHaveAccessibleDescription('已超出 67 个字')
    await expect(digits).toHaveText('67')
    await expect.poll(() => digits.evaluate(el => {
      const [tens, ones] = Array.from(el.children, n => new DOMMatrixReadOnly(getComputedStyle(n).transform).e)
      // Compare the leading and trailing advance edges in the ring's coordinate system.
      return el.getAttribute('text-anchor') === 'middle' && tens < 0 && ones > 0 &&
        Math.abs(tens - 8.43 / 2 + ones + 7.48 / 2 + .38) < .1
    })).toBe(true)
    if (!touch) {
      const [arc, slot] = await meter.evaluate(el => ['rect + rect', 'text'].map(selector => {
        const style = getComputedStyle(el.querySelector(selector))
        return [style.transitionDuration.split(',')[0], style.transitionTimingFunction.split('),')[0]]
      }))
      assert.notEqual(arc[0], '0s')
      assert.deepEqual(arc, slot)
    }
    const svg = meter.locator('svg')
    const fieldY = (await field.boundingBox()).y
    const viewportX = (await svg.boundingBox()).x
    for (const [count, width] of [[99, 32], [100, 32], [999, 32], [1000, 44], [10000, 52], [999, 32]]) {
      await field.fill('岸'.repeat(80 + count))
      await expect(digits).toHaveText(String(count))
      await expect(meter).toHaveCSS('width', width + 'px')
      // The viewport must stay anchored through 999 ↔ 1000. A fractional
      // animated viewport width used to round up just before the final frame.
      await expect(svg).toHaveCSS('width', '32px')
      await expect(svg).toHaveCSS('height', '32px')
      assert(Math.abs((await svg.boundingBox()).x - viewportX) < .1)
      await expect.poll(() => meter.locator('rect').first().evaluate(r => Math.round(r.getBBox().width))).toBe(width - 4)
      assert(Math.abs((await field.boundingBox()).y - fieldY) < 1)
      assert(await digits.evaluate(g => [...g.children].every(n => new DOMMatrixReadOnly(getComputedStyle(n).transform).d === 1)))
    }
    // Keep local word motion independent of a cascading paragraph.
    await field.fill('午后退潮，浅滩露出一条白色的沙脊。\n' + 'a'.repeat(91))
    const mixed = await field.evaluate(async node => {
      const frame = node.parentElement
      const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      // Simulate losing focus before the IME could send compositionend.
      node.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      node.blur()
      node.focus({ preventScroll: true })
      node.setSelectionRange(0, 0)
      node.scrollTop = 0
      await paint()
      let slide = false, fade = false, fragmented = false
      const watch = new MutationObserver(() => {
        const blocks = frame.querySelectorAll('.eu-textarea-flow > span > span')
        slide ||= !!blocks[0]?.querySelector('.eu-reflow-in')
        fade ||= !!blocks[1]?.querySelector('.eu-reflow-previous')
        fragmented ||= !!blocks[1]?.querySelector('i')
      })
      watch.observe(frame, { childList: true, subtree: true })
      node.style.width = '170px'
      await paint()
      node.style.removeProperty('width')
      await paint()
      watch.disconnect()
      return [slide, fade, fragmented]
    })
    assert.deepEqual(mixed, [!touch && wrap[3], !touch, false])
    await expect(card('notes').locator('.eu-textarea-flow')).toHaveCount(0)
    // Continuous, unbroken text used to move off the end as the box
    // narrowed. Exercise the middle and the end including reduced motion.
    await field.fill('a'.repeat(1080))
    const long = await field.evaluate(async node => {
      const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const range = () => node.scrollHeight - node.clientHeight
      // Find a wrapping boundary in the actual font. Both boxes report
      // the same integral clientWidth despite having different line counts.
      let pair
      for (let mid = 164; mid <= 210 && !pair; mid++) {
        node.style.width = (mid - .375) + 'px'
        const narrow = range(), client = node.clientWidth
        node.style.width = (mid + .375) + 'px'
        if (client === node.clientWidth && narrow > range()) pair = [mid - .375, mid + .375]
      }
      node.style.width = ''
      await frame()
      if (!pair) throw new Error('No subpixel line break in the long note')
      let snapshots = 0, fragments = 0, error = 0
      const watch = new MutationObserver(() => {
        const frame = node.parentElement
        snapshots = Math.max(snapshots, frame.querySelectorAll('.eu-reflow-previous').length)
        fragments = Math.max(fragments, frame.querySelectorAll('.eu-textarea-flow i').length)
      })
      watch.observe(node.parentElement, { childList: true, subtree: true })
      for (const place of [1, .45]) {
        node.scrollTop = Math.round(range() * place)
        await frame()
        const fraction = node.scrollTop / range()
        for (const w of [160, 195, 173, ...pair, 0]) {
          node.style.width = w ? w + 'px' : ''
          await frame()
          error = Math.max(error, Math.abs(fraction * range() - node.scrollTop))
        }
      }
      watch.disconnect()
      return { snapshots, fragments, error, length: node.textLength }
    })
    assert.equal(long.fragments, 0)
    assert.equal(long.snapshots, touch ? 0 : 1)
    assert.equal(long.length, 1080)
    assert(long.error <= 1, JSON.stringify(long))
    await field.fill('长文本\n'.repeat(20))
    await expect(card('notes').locator('.eu-textarea-flow')).toHaveCount(0)
    await expect(rail).toHaveAttribute('data-overflow')
    await expect(field).toHaveCSS('scrollbar-width', 'none')
    await expect(field).toHaveCSS('padding-inline-start', '14px')
    await expect(field).toHaveCSS('padding-inline-end', '14px')
    await field.blur()
    await expect(rail).toHaveCSS('opacity', '0')
    await expect(rail).toHaveCSS('pointer-events', 'none')
    await expect(field).toHaveCSS('padding-inline-start', '16px')
    await expect(field).toHaveCSS('padding-inline-end', '12px')
    // Use the layout height used by the thumb. Animated glass ancestors
    // can add a fraction of a pixel to screen-space bounding boxes.
    const railHeight = () => rail.evaluate(el => el.clientHeight)
    const short = await railHeight()
    for (const name of ['自由调整', '仅调高度', '仅调宽度']) await press(button(card('notes'), name))
    await expect(grip).toHaveCount(0)
    await expect.poll(railHeight).toBe(short + 14)
    await press(button(card('notes'), '固定尺寸'))
    await field.focus()
    await expect(rail).toHaveCSS('pointer-events', 'auto')
    await expect(rail.locator('span')).toHaveCSS('width', '3px')
    await field.evaluate(el => { el.scrollTop = 0 })
    const thumb = rail.locator('span')
    await expect(thumb.locator('line')).toHaveCSS('stroke-linecap', 'round')
    const fromTop = () => thumb.evaluate(el => el.getBoundingClientRect().top - el.parentElement.getBoundingClientRect().top)
    await expect.poll(fromTop).toBeLessThan(1)
    // WebKit can reveal the caret underneath the sticky gallery header
    // after the resize-mode buttons move focus. Aim at the visible rail.
    await center(field)
    const track = await rail.boundingBox()
    const trackX = track.x + track.width / 2
    const trackY = track.y + track.height - 4
    if (touch) await page.touchscreen.tap(trackX, trackY)
    else {
      const ink = control => control.evaluate(el => getComputedStyle(el).color)
      await grip.hover()
      await expect(grip).toHaveCSS('opacity', '1')
      await expect.poll(() => grip.evaluate(el => el.getAnimations().length)).toBe(0)
      const hoverInk = await ink(grip)
      await page.mouse.down()
      await expect.poll(() => ink(grip)).not.toBe(hoverInk)
      await expect.poll(() => grip.evaluate(el => el.getAnimations().length)).toBe(0)
      const pressedInk = await ink(grip)
      await page.mouse.up()
      // On WebKit releasing the corner can scroll the focused editor
      // back into view. Target the live thumb after that focus change.
      await rail.hover({ position: { x: 8, y: 5 } })
      await expect(rail).toHaveCSS('opacity', '1')
      await expect(rail).toHaveCSS('color', hoverInk)
      await expect(rail.locator('span')).toHaveCSS('width', '3px')
      await page.mouse.down()
      await expect(rail).toHaveCSS('color', pressedInk)
      const live = await rail.boundingBox()
      await page.mouse.move(live.x + live.width / 2, live.y + live.height - 4, { steps: 8 })
      await page.mouse.up()
    }
    await expect.poll(() => field.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    await expect.poll(fromTop).toBeGreaterThan(1)
    if (!touch) {
      // Grab the edge of a nearly full thumb. A reversal after dragging
      // past the bottom must move up immediately, without a dead zone.
      await field.fill('a'.repeat(91))
      await center(field)
      await field.evaluate(el => { el.scrollTop = el.scrollHeight })
      const pos = () => field.evaluate(el => el.scrollTop)
      const max = await field.evaluate(el => el.scrollHeight - el.clientHeight)
      assert(max > 0)
      await expect.poll(() => thumb.evaluate(t =>
        Math.abs(t.parentElement.getBoundingClientRect().bottom - t.getBoundingClientRect().bottom))).toBeLessThan(1)
      const t = await thumb.boundingBox()
      const arc = await grip.locator('svg').boundingBox()
      assert(Math.abs(t.x + t.width / 2 - (arc.x + arc.width * 12.5 / 16)) < .6)
      const x = t.x - 5, y = t.y + t.height - 3
      await page.mouse.move(x, y)
      await page.mouse.down()
      assert.equal(await pos(), max)
      await page.mouse.move(x, y + 24)
      await page.mouse.move(x, y + 20)
      await expect.poll(pos).toBeLessThan(max)
      await page.mouse.up()
      await field.evaluate(el => { el.scrollTop = el.scrollHeight })
      await grip.hover()
      const pageY = await page.evaluate(() => scrollY)
      await page.mouse.wheel(0, -60)
      await expect.poll(pos).toBe(0)
      assert.equal(await page.evaluate(() => scrollY), pageY)
    }
    await field.fill('海岸\n退潮')
    await expect(field).toHaveValue('海岸\n退潮')
    await expect(field).toHaveAccessibleDescription('还可输入 75 个字')
    const check = card('notes').getByRole('checkbox', { name: '分享时附上说明' })
    await expect(check).toBeChecked()
    const square = card('notes').locator(glass ? '.eu-row-check' : '.checkbox__control')
    const label = await card('notes').getByText('分享时附上说明').boundingBox()
    const box = await square.boundingBox()
    assert.equal(box.width, 18)
    assert.equal(box.height, 18)
    const clickAt = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
    await clickAt(label.x + 5, label.y + label.height / 2)
    await expect(check).toBeChecked()
    await clickAt(box.x - 4, box.y + box.height / 2)
    await expect(check).toBeChecked()
    if (lens) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await expect.poll(() => square.locator('span').evaluate(el =>
        parseFloat(getComputedStyle(el).scale))).toBeGreaterThan(1.03)
      assert.equal((await square.boundingBox()).width, box.width)
      await page.mouse.up()
    } else await clickAt(box.x + box.width / 2, box.y + box.height / 2)
    await expect(check).not.toBeChecked()
    await field.focus()
    await page.keyboard.press('Tab')
    await expect(check).toBeFocused()
    await page.keyboard.press('Space')
    await expect(check).toBeChecked()
    await expect(field).toHaveValue('海岸\n退潮')

    const tabs = card('tabs')
    const current = tabs.getByRole('tab', { name: '最近' })
    const browse = tabs.getByRole('tab', { name: '浏览' })
    await center(current)
    const shelf = glass && await tabs.locator('.eu-show-file-shelf').elementHandle()
    if (touch) await press(browse)
    else await current.press('ArrowRight')
    await expect(browse).toHaveAttribute('aria-selected', 'true')
    const panel = tabs.getByRole('tabpanel', { name: '浏览' })
    await expect(panel).toContainText('颜色与间距')
    await expect(browse).toHaveAttribute('aria-controls', await panel.getAttribute('id'))
    await page.keyboard.press('Tab')
    await expect(panel).toBeFocused()
    await expect(panel).toHaveCSS('outline-style', 'solid')
    if (glass) {
      // The static lens must survive a tab change without catching input.
      assert(shelf && await shelf.evaluate(el => {
        const track = el.parentElement.querySelector('[role=tablist]')
        const a = el.getBoundingClientRect(), b = track.getBoundingClientRect()
        return el.isConnected && el.matches('.dk-glass-surface') && getComputedStyle(el).pointerEvents === 'none' &&
          Math.abs(a.width - b.width) < 1 && Math.abs(a.x - b.x) < 1 && a.y >= b.bottom
      }))
      await checkGlassRows(card('switch'), panel)
      const trigger = button(card('popover'), '编辑说明')
      const editor = page.getByRole('dialog', { name: '编辑照片说明' })
      const input = editor.getByRole('textbox', { name: '照片说明' })
      await center(trigger)
      await press(trigger)
      // Leave the mobile keyboard closed until the field is requested.
      await expect(editor).toBeFocused()
      await withinViewport(editor)
      await page.keyboard.press('Tab')
      await expect(input).toBeFocused()
      await input.fill('放弃')
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await press(trigger)
      await expect(input).toHaveValue('灯塔下的海岸')
      await input.fill('')
      await press(button(editor, '保存说明'))
      await expect(input).toBeFocused()
      assert(await input.evaluate(el => el.validity.valueMissing))
      await input.fill('堤岸和白帆')
      await press(button(editor, '保存说明'))
      await expect(editor).toHaveCount(0)
      await expect(card('popover').getByText('堤岸和白帆')).toBeVisible()
      await expect(trigger).toBeFocused()
    }

    // The default tab list finishes scrolling its selected tab after the
    // transition. Let it finish before jumping directly past the other cards.
    if (!glass && !touch) await settledFrame(page)
    const region = card('scroll').getByRole('region', { name: '最近影集' })
    await center(region)
    if (lens) await expect(card('scroll').locator('.eu-scroll-frame')).toHaveCSS('backdrop-filter', /dk-rim-/)
    await expect(region).toHaveAttribute('tabindex', '0')
    await expect(region.locator('li').first()).toHaveCSS('border-bottom-width', '0px')
    const partial = await region.evaluate(el => {
      const row = el.querySelectorAll('li')[4].getBoundingClientRect()
      return (el.getBoundingClientRect().bottom - row.top) / row.height
    })
    assert(Math.abs(partial - .5) < .1, 'Visible fraction of fifth album: ' + partial)
    await expect(region).toHaveAttribute('data-overflow-y-end')
    const mask = () => region.evaluate(el => getComputedStyle(el).maskImage)
    const atTop = await mask()
    const fades = await region.evaluate(() =>
      matchMedia('(forced-colors: none) and (prefers-contrast: no-preference)').matches)
    if (fades) {
      assert.match(atTop, /linear-gradient/)
      await region.evaluate(el => { el.scrollTop = 80 })
      await expect.poll(mask).not.toBe(atTop)
    }
    const inMiddle = await mask()
    await region.focus()
    await expect(region).toBeInViewport({ ratio: .95 })
    const before = await page.evaluate(() => scrollY)
    await region.press('End')
    await expect.poll(() => region.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true)
    await expect(region).not.toHaveAttribute('data-overflow-y-end')
    const clearance = edge => region.evaluate((el, edge) => {
      const rail = el.parentElement.querySelector('.eu-scrollbar[data-orientation="vertical"]')
      const thumb = rail.firstElementChild.getBoundingClientRect()
      return Math.abs(rail.getBoundingClientRect()[edge] - thumb[edge])
    }, edge)
    await expect.poll(async () => Math.abs(await clearance('bottom') - 2)).toBeLessThan(1)
    if (fades) {
      await expect.poll(mask).not.toBe(inMiddle)
      assert.notEqual(await mask(), atTop)
    }
    await region.press('Home')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0)
    await expect.poll(async () => Math.abs(await clearance('top') - 2)).toBeLessThan(1)
    if (fades) await expect.poll(mask).toBe(atTop)
    assert.equal(await page.evaluate(() => scrollY), before)

    const trigger = button(card('toast'), '归档影集')
    const dialog = page.getByRole('alertdialog', { name: '归档「海岸」？' })
    await center(trigger)
    await press(trigger)
    await expect(dialog).toHaveAccessibleDescription('影集将移出最近列表，照片仍会保留。')
    await expect(button(dialog, '取消')).toBeFocused()
    await withinViewport(dialog)
    // Measure the visible face, excluding the close button's transparent hit padding.
    await expect.poll(() => dialog.evaluate(el => {
      const root = el.closest('.dk-dialog,.modal__dialog').getBoundingClientRect()
      const close = el.querySelector('.dk-dialog-header button svg, .close-button').getBoundingClientRect()
      const heading = el.querySelector('h2,h3,[slot=title],.modal__heading').getBoundingClientRect()
      const primary = Array.from(el.querySelectorAll('button')).at(-1).getBoundingClientRect()
      const pad = close.width === 44 ? 8 : 0
      const insets = [close.top - root.top + pad, root.right - close.right + pad,
        heading.left - root.left, root.right - primary.right, root.bottom - primary.bottom]
      return Math.max(...insets) - Math.min(...insets)
    })).toBeLessThanOrEqual(1)
    if (touch) await page.touchscreen.tap(3, 3)
    else await page.mouse.click(3, 3)
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    await press(trigger)
    await press(button(dialog, '归档'))
    await expect(dialog).toHaveCount(0)
    const undo = button(page, '撤销')
    const toast = page.getByRole('dialog', { name: '已归档「海岸」' })
    const target = page.getByRole('region', { name: '通知' })
    await expect(toast).toBeVisible()
    await expect(button(card('toast'), '恢复影集')).toBeFocused()
    await expect(target).toHaveAttribute('aria-live', 'polite')
    await expect(toast.locator('.eu-toast-content')).toHaveCSS('opacity', '1')
    await withinViewport(toast)
    assert.deepEqual(await toast.evaluate(el => Array.from(el.querySelectorAll('button'), button => button.offsetHeight)), [32, 32])
    const appearance = await toast.evaluate(el => {
      const surface = el.querySelector('.eu-toast-surface')
      const material = CSS.supports('backdrop-filter: blur(1px)') &&
        matchMedia('screen and (forced-colors: none) and (not (prefers-contrast: more)) and (not (prefers-reduced-transparency: reduce))').matches
      return {
        background: getComputedStyle(el, '::before').backgroundColor,
        panel: surface && getComputedStyle(surface).backgroundColor,
        opacity: surface && getComputedStyle(surface).opacity,
        coating: surface && getComputedStyle(surface, '::before').backgroundColor,
        tint: surface && parseFloat(getComputedStyle(surface).getPropertyValue('--eu-toast-tint')),
        panelTint: surface && parseFloat(getComputedStyle(surface).getPropertyValue('--dk-glass-panel-tint')),
        lens: getComputedStyle(surface ?? el, '::before').backdropFilter,
        material, animating: el.getAnimations().length,
      }
    })
    assert.equal(appearance.background === 'rgba(0, 0, 0, 0)', glass, JSON.stringify(appearance))
    assert.equal(appearance.lens !== 'none', glass && appearance.material, JSON.stringify(appearance))
    if (glass) {
      assert.equal(appearance.opacity, '1', JSON.stringify(appearance))
      if (appearance.material) {
        assert.notEqual(appearance.coating, 'rgba(0, 0, 0, 0)')
        assert(appearance.tint > appearance.panelTint && appearance.tint < 100, JSON.stringify(appearance))
      } else assert.match(appearance.panel, /^rgb\(/, 'Opaque fallback for glass without a lens')
    }
    if (touch) {
      assert.equal(appearance.animating, 0)
      await press(undo)
    } else {
      await page.keyboard.press('F6')
      await expect(target).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(toast).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(undo).toBeFocused()
      await page.keyboard.press('Enter')
    }
    await expect(trigger).toBeVisible()
    const restored = page.getByRole('dialog', { name: '已恢复「海岸」' })
    await expect(restored).toBeVisible()
    await expect(page.locator('.eu-toast')).toHaveCount(1)
    if (touch) await press(button(restored, '关闭通知'))
    else {
      await page.keyboard.press('F6')
      if (glass) {
        await expect(restored.locator('.eu-toast-content')).toHaveCSS('opacity', '1')
        await restored.evaluate(el => {
          // Sample the real exit before the library removes the message.
          const observer = new MutationObserver(() => {
            if (!el.hasAttribute('data-ending-style')) return
            observer.disconnect()
            const animation = el.getAnimations().find(a => a.transitionProperty === '--eu-glass-popup-strength')
            if (!animation) return
            animation.currentTime = animation.effect.getTiming().duration / 2
            const surface = el.querySelector('.eu-toast-surface')
            const filter = getComputedStyle(surface, '::before').backdropFilter
            window.toastExit = {
              root: getComputedStyle(el).opacity,
              surface: getComputedStyle(surface).opacity,
              content: Number(getComputedStyle(el.querySelector('.eu-toast-content')).opacity),
              lens: Number(filter.match(/opacity\(([\d.]+)\)/)?.[1]),
            }
          })
          observer.observe(el, { attributes: true, attributeFilter: ['data-ending-style'] })
        })
      }
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      if (glass) {
        const exit = await page.evaluate(() => window.toastExit)
        assert(exit && exit.root === '1' && exit.content > 0 && exit.content < 1, JSON.stringify(exit))
        if (appearance.material) {
          assert.equal(exit.surface, '1')
          assert(Math.abs(exit.content - exit.lens) < .01, JSON.stringify(exit))
        } else {
          assert(Math.abs(exit.content - Number(exit.surface)) < .01, JSON.stringify(exit))
        }
      }
    }
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    const example = card('toast')
    await center(example)
    await press(button(example, '收藏影集'))
    await press(button(example, '置顶影集'))
    const older = target.locator('[data-behind] .eu-toast-content')
    const front = target.locator('.eu-toast').first()
    await expect(front.getByRole('button')).toHaveCount(1)
    await expect(button(front, '关闭通知')).toBeVisible()
    await expect(older).toHaveCSS('visibility', 'hidden')
    await expect.poll(() => front.evaluate(el => {
      const middle = el.parentElement.querySelector('[data-folded=middle]')
      return middle && Math.round(el.getBoundingClientRect().top - middle.getBoundingClientRect().top)
    })).toBe(10)
    if (!touch) {
      await front.hover()
      await expect(older).toHaveCSS('visibility', 'hidden')
      await expect.poll(() => front.evaluate(el => parseFloat(getComputedStyle(el).scale))).toBeGreaterThan(1.015)
      assert(await front.locator('.eu-toast-layout').evaluate(el => el.getBoundingClientRect().width > el.offsetWidth * 1.01))
    }
    if (touch) await press(front.locator('.eu-toast-title'))
    else {
      const title = front.locator('.eu-toast-title')
      const origin = await title.boundingBox()
      const x = Math.round(origin.x + origin.width / 2), y = Math.round(origin.y + origin.height / 2)
      await page.mouse.move(x, y)
      await page.mouse.down()
      await expect(older).toHaveCSS('visibility', 'visible')
      await expect(older.locator('.eu-toast-layout')).toHaveCSS('opacity', '1')
      await expect(older.locator('..')).toHaveAttribute('inert')
      await expect(target).not.toHaveAttribute('data-eu-open')
      const bottom = () => target.evaluate(el => el.getBoundingClientRect().bottom)
      const before = await bottom()
      for (const dy of [-85, 21]) {
        if (dy > 0) {
          await page.mouse.move(x, y)
          await page.mouse.down()
        }
        await page.mouse.move(x, y + dy, { steps: 4 })
        await expect(target).toHaveAttribute('data-eu-moving')
        const fraction = (await bottom() - before) / dy
        assert(fraction > .18 && fraction < .6, String(fraction))
        if (glass) assert(await front.evaluate(row => {
          const stretch = new DOMMatrixReadOnly(getComputedStyle(row).transform)
          return stretch.a < 1 && stretch.d > 1
        }))
        await page.mouse.up()
        await expect(target).not.toHaveAttribute('data-eu-open')
        await expect(target).not.toHaveAttribute('data-eu-moving')
        await expect.poll(bottom).toBe(before)
      }
      await press(title)
    }
    await expect(older).toBeVisible()
    await expect(older).toContainText('已收藏「山野」')
    await withinViewport(older)
    if (!touch) {
      await expect(target).toHaveAttribute('data-eu-open')
      await older.hover()
      await expect(older).toBeVisible()
      await page.mouse.move(2, 2)
      await expect(older).toBeVisible()
      await press(front.locator('.eu-toast-title'))
      await expect(older).toHaveCSS('visibility', 'hidden')
      await page.keyboard.press('F6')
      await expect(older).toBeVisible()
    }
    if (touch) await press(button(front, '关闭通知'))
    else {
      await page.keyboard.press('Escape')
      await expect(older).toHaveCSS('visibility', 'hidden')
      const title = front.locator('.eu-toast-title')
      await title.hover()
      const box = await title.boundingBox()
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2 - 125, box.y + box.height / 2, { steps: 6 })
      await front.evaluate(row => {
        const observer = new MutationObserver(() => {
          if (!row.hasAttribute('data-ending-style')) return
          observer.disconnect()
          const next = row.nextElementSibling
          window.toastOrder = Number(getComputedStyle(row).zIndex) > Number(getComputedStyle(next).zIndex)
        })
        observer.observe(row, { attributes: true })
      })
      await page.mouse.up()
      await expect.poll(() => page.evaluate(() => window.toastOrder)).toBe(true)
    }
    await expect(target.locator('.eu-toast')).toHaveCount(1)
    // Open the log with one message still live, including on narrow glass screens.
    const logButton = button(example, '通知记录 · 4')
    await press(logButton)
    const history = page.getByRole('dialog', { name: '通知记录' })
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    await expect(history.getByRole('listitem')).toHaveCount(4)
    await expect(history.getByRole('listitem').first()).toContainText('已置顶「林间」')
    await expect(history.getByRole('listitem').last()).toContainText('已归档「海岸」')
    // A fractional line box can move the rasterized baseline by a pixel
    // when the centered modal releases its transform on an odd viewport.
    const copy = history.getByRole('listitem').first().locator('span')
    await expect(copy).toHaveCSS('line-height', '20px')
    await expect(button(history, '撤销')).toHaveCount(0)
    await withinViewport(history)
    await page.keyboard.press('Escape')
    await expect(history).toHaveCount(0)
    await expect(logButton).toBeFocused()
    await press(button(example, '取消置顶'))
    const heading = front.locator('.eu-toast-title')
    const ink = front.locator('.eu-toast-content')
    const shade = front.locator('.eu-toast-shadow')
    // Overscan must never expand the hit area or move the resting card.
    await expect.poll(() => front.evaluate(el => {
      const r = el.getBoundingClientRect(), region = el.parentElement
      const port = region.getBoundingClientRect()
      const beyond = document.elementFromPoint(r.left - 28, r.top + 20)
      return port.left < r.left - 88 && port.bottom > innerHeight + 84 &&
        !region.contains(beyond) && region.scrollHeight === region.clientHeight &&
        region.scrollWidth === region.clientWidth
    })).toBe(true)
    if (touch) {
      // With reduced motion there is no transition to signal cleanup.
      const face = await heading.boundingBox()
      await page.mouse.move(face.x + face.width / 2, face.y + face.height / 2)
      await page.mouse.down()
      await page.mouse.move(face.x + face.width / 2 - 16, face.y + face.height / 2)
      await expect(front).toHaveAttribute('data-eu-swipe', 'left')
      await page.mouse.up()
      await expect(front).not.toHaveAttribute('data-eu-returning')
      await expect(ink).toHaveCSS('mask-image', 'none')
    } else {
      await heading.hover()
      const face = await heading.boundingBox()
      await page.mouse.down()
      await expect(ink).toHaveCSS('mask-image', 'none')
      await expect.poll(() => front.evaluate(el => parseFloat(getComputedStyle(el).scale))).toBeLessThan(.99)
      await page.mouse.move(face.x + face.width / 2 - 110, face.y + face.height / 2)
      await page.mouse.move(face.x + face.width / 2 - 73, face.y + face.height / 2)
      if (glass) await expect.poll(() => front.evaluate(el => {
        const [x, y = x] = getComputedStyle(el).scale.split(' ').map(Number)
        return x - y
      })).toBeGreaterThan(.01)
      // Freeze the spring inside the feathered edge, then take it back
      // with a real press. Neither the card nor its mask should jump.
      await front.evaluate(el => el.addEventListener('transitionrun', function freeze(event) {
        if (event.target !== el || event.propertyName !== '--eu-toast-offset') return
        el.removeEventListener('transitionrun', freeze)
        const motion = el.getAnimations().find(a => a.transitionProperty === event.propertyName)
        motion.pause()
        motion.currentTime = 42
      }))
      await page.mouse.up()
      await expect.poll(() => front.evaluate(el => el.getAnimations().some(a => a.playState === 'paused'))).toBe(true)
      const readSwipe = () => front.evaluate(el => {
        const style = getComputedStyle(el)
        const mask = selector => parseFloat(getComputedStyle(el.querySelector(selector)).maskPosition)
        const strength = Number(getComputedStyle(el.querySelector('.eu-toast-content')).opacity)
        const close = Number(getComputedStyle(el.querySelector('.eu-toast-layout > button')).opacity)
        return [parseFloat(style.translate), mask('.eu-toast-content'), mask('.eu-toast-shadow'), strength, close]
      })
      const before = await readSwipe()
      await page.mouse.down()
      const after = await readSwipe()
      assert(before[0] < -1 && before.every((v, i) => Math.abs(after[i] - v) < .1), JSON.stringify({ before, after }))
      await page.mouse.move(face.x + face.width / 2 - 25, face.y + face.height / 2)
      await expect(front).toHaveAttribute('data-eu-swipe', 'right')
      await page.mouse.up()
      await expect(front).not.toHaveAttribute('data-eu-swipe')
      await expect(front).not.toHaveAttribute('data-eu-pressed')
      await expect(ink).toHaveCSS('mask-image', 'none')
      // Hover hit testing can pick a different point as the row settles.
      // Start and finish this measured swipe from the same coordinates.
      const startX = Math.round(face.x + face.width / 2)
      const startY = Math.round(face.y + face.height / 2)
      await page.mouse.move(startX, startY)
      await page.mouse.down()
      await page.mouse.move(startX - 110, startY, { steps: 8 })
      await expect(front).toHaveAttribute('data-eu-swipe', 'left')
      await expect(front).toHaveCSS('mask-image', 'none')
      await expect(ink).not.toHaveCSS('mask-image', 'none')
      await expect(shade).not.toHaveCSS('mask-image', 'none')
      // A held swipe must already feather the trailing end, even before
      // pointerup. On the default face the outline should be gone first.
      const [offset, , , strength, close] = await readSwipe()
      assert(Math.abs(offset + 110) < 1, String(offset))
      assert(strength > .5 && strength < 1, String(strength))
      assert(close > 0 && close < 1, String(close))
      if (!glass) {
        const stroke = await front.evaluate(el => getComputedStyle(el, '::before').borderTopColor)
        assert.match(stroke, /(?:transparent|[,/]\s*0\))$/)
      }
      assert(await shade.evaluate(el => {
        const rect = el.getBoundingClientRect(), face = el.parentElement.getBoundingClientRect()
        return rect.left < face.left - 80 && rect.bottom > face.bottom + 80 &&
          getComputedStyle(el).pointerEvents === 'none' &&
          getComputedStyle(el, '::before').boxShadow !== 'none'
      }))
      if (glass) assert(await front.locator('.eu-toast-surface').evaluate(el => {
        const coating = getComputedStyle(el, '::before')
        const refracting = coating.backdropFilter !== 'none'
        return (getComputedStyle(el).maskImage === 'none') === refracting &&
          (!refracting || coating.maskImage.includes('gradient'))
      }))
      await page.mouse.up()
      await expect(target.locator('.eu-toast')).toHaveCount(0)
      await button(example, '置顶影集').focus()
      for (let i = 0; i < 6; i++) await page.keyboard.press('Enter')
      // Query the painted layers directly. Firefox's automation bridge can
      // crash when evaluating all inert descendants through a role locator.
      const hidden = page.locator('.eu-toast-region [data-folded=hidden]')
      await expect(hidden.first()).toBeAttached()
      // A zero-height surface can still paint two 1px borders while retiring.
      // Keep the card intact during the fade, then stop painting altogether.
      assert(await hidden.evaluateAll(rows => rows.every(row => {
        const surface = row.querySelector('.eu-toast-surface')
        const style = surface ? getComputedStyle(surface) : getComputedStyle(row, '::before')
        return style.visibility === 'hidden' || parseFloat(style.height) >= 52
      })))
      await expect(hidden.first()).toHaveCSS('visibility', 'hidden')
      // Use the same six messages on a short screen, including the
      // non-sticky header that scrolls back into view in landscape.
      await heading.click()
      await expect(target).toHaveAttribute('data-eu-open', 'true')
      // Scroll to the full extent, not to a transient height mid-expansion.
      const stack = page.locator('.eu-toast-region')
      await expect.poll(() => stack.evaluate(region => {
        const rows = [...region.querySelectorAll('.eu-toast')]
        return rows.length === 6 && rows.every(row => row.offsetHeight >= 52)
      })).toBe(true)
      for (const viewport of [{ width: 320, height: 464 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport)
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
        await expect.poll(() => stack.evaluate(region => {
          const header = document.querySelector('.eu-suite-header')
          const top = header.getBoundingClientRect()
          const list = region.parentElement.getBoundingClientRect()
          return top.top >= 0 && list.top >= top.bottom - .1 && list.top <= top.bottom + 1.1 && list.bottom <= innerHeight + 1 &&
            region.scrollHeight > region.clientHeight &&
            header.contains(document.elementFromPoint(top.right - 28, top.top + top.height / 2))
        })).toBe(true)
        // Place an actual row across the boundary, even if it would
        // otherwise fall in the gap between two messages.
        await stack.evaluate(el => {
          const cutoff = el.parentElement.getBoundingClientRect().top
          const first = [...el.querySelectorAll('.eu-toast')].find(row => row.getBoundingClientRect().top < cutoff - 15)
          if (first) el.scrollTop -= cutoff - first.getBoundingClientRect().top - 12
        })
        await expect.poll(() => stack.evaluate(el => [...el.querySelectorAll('.eu-toast-content')]
          .some(face => getComputedStyle(face).maskImage.includes('gradient')))).toBe(true)
        await stack.evaluate(el => { el.scrollTop = -el.scrollHeight })
        await expect(stack.locator('.eu-toast').last()).toBeInViewport({ ratio: .95 })
        await expect.poll(() => stack.evaluate(el => el.scrollLeft === 0 && el.scrollWidth === el.clientWidth)).toBe(true)
        await stack.evaluate(el => { el.scrollTop = 0 })
        await expect(front).toBeInViewport({ ratio: .95 })
        // A vertical pull past the newest message starts on the first move.
        // The layer must stay under the toolbar while its scrollport moves.
        const face = await front.locator('.eu-toast-title').boundingBox()
        const x = face.x + 12, y = face.y + face.height / 2
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x, y - 52)
        await expect(stack).toHaveAttribute('data-eu-moving')
        const pull = () => stack.evaluate(el => el.getBoundingClientRect().top +
          parseFloat(getComputedStyle(el).getPropertyValue('--eu-toast-bleed')) - el.parentElement.getBoundingClientRect().top)
        assert(await pull() < -10)
        await page.mouse.up()
        await expect.poll(pull).toBe(0)
        await expect(stack).toHaveAttribute('data-eu-open')
      }
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    return { skin, touch, notes: true, tabs: true, edit: glass, scroll: true, confirm: true, undo: true, stack: true, history: true }
  } finally { await page.close() }
}
