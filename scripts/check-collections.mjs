import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkCollections(browser, base, skin, touch = false) {
  const page = await browser.newPage({ viewport: touch ? { width: 320, height: 640 } : { width: 1189, height: 950 },
    timezoneId: 'Asia/Shanghai', hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const card = name => page.locator('[data-component="' + (skin === 'glass' ? 'glass-' : '') + name + '"]')
  const click = el => touch ? el.tap() : el.click()
  const popup = page.locator('.eu-collection-popup')
  async function contained() {
    await expect(popup).toBeVisible()
    const box = await popup.boundingBox()
    const viewport = page.viewportSize()
    assert(box && box.x >= -1 && box.x + box.width <= viewport.width + 1 && box.y >= -1 &&
      box.y + box.height <= viewport.height + 1, JSON.stringify(box))
    if (touch) assert.equal(await popup.evaluate(el => el.getAnimations().length), 0)
  }
  try {
    // Local midnight has passed in Shanghai, not UTC.
    await page.clock.setFixedTime(new Date('2026-12-17T17:00:00Z'))
    await page.goto(base + '?mode=' + (touch ? 'light' : 'dark') + '#' + skin)
    const more = card('menu').getByRole('button', { name: '更多照片操作' })
    await more.waitFor()
    await page.evaluate(() => document.fonts.ready)
    if (skin === 'default') {
      // Measure visible faces, not the extended hit areas or status halo.
      const corners = await page.locator('.eu-show-profile-card').evaluate(card => {
        const box = card.getBoundingClientRect()
        return [
          ['.eu-show-profile-avatar', 'top', 'left'],
          ['.eu-show-profile-online', 'top', 'right'],
          ['.eu-show-profile-tag', 'bottom', 'left'],
          ['.card__footer button', 'bottom', 'right'],
        ].map(([selector, y, x]) => {
          const face = card.querySelector(selector).getBoundingClientRect()
          return [selector, Math.abs(box[y] - face[y]), Math.abs(box[x] - face[x])]
        })
      })
      for (const [, a, b] of corners) {
        assert(Math.abs(a - b) < .5 && Math.abs(b - corners[0][2]) < .5, JSON.stringify(corners))
      }
    }
    const area = card('menu').getByRole('group', { name: '照片操作' })
    if (touch) await click(more)
    else {
      await area.scrollIntoViewIfNeeded()
      await area.focus()
      await page.keyboard.press('Tab')
      await expect(more).toBeFocused()
      await page.keyboard.press('ArrowDown')
    }
    const favorite = page.getByRole('menuitem', { name: '收藏照片' })
    await contained()
    if (!touch) {
      await expect(favorite).toBeFocused()
      const pin = page.getByRole('menuitem', { name: '置顶照片' })
      await pin.hover()
      await expect(pin).toBeFocused()
      await page.keyboard.press('ArrowUp')
      await expect(favorite).toBeFocused()
      // The pointer is still on the second command. Only the first has a wash.
      await expect(pin).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await pin.hover({ position: { x: 18, y: 19 } })
      await expect(pin).toBeFocused()
      await favorite.hover()
      await expect(favorite).toBeFocused()
      await popup.hover({ position: { x: 3, y: 20 } })
      await favorite.hover()
      // Re-entering a still-focused command must not repeat the last
      // row-to-row slide. Check the first frame rather than the resting wash.
      const reentry = await favorite.evaluate(el => {
        const move = el.getAnimations({ subtree: true }).find(a => a.animationName === 'eu-command-follow')
        if (move) move.currentTime = 0
        return getComputedStyle(el, '::before').translate
      })
      assert(['none', '0px', '0px 0px'].includes(reentry), reentry)
    }
    await popup.evaluate(el => {
      const observer = new MutationObserver(() => {
        if (!el.isConnected || !el.hasAttribute('data-exiting')) return
        document.documentElement.dataset.exitingAction = el.querySelector('[role=menuitem]')?.textContent
        document.documentElement.dataset.exitWash = String(Array.from(el.querySelectorAll('.eu-command'))
          .some(item => getComputedStyle(item, '::before').content !== 'none'))
      })
      observer.observe(el, { attributes: true, childList: true, subtree: true, characterData: true })
    })
    await click(favorite)
    await expect(popup).toHaveCount(0)
    if (!touch) {
      assert.equal(await page.locator('html').getAttribute('data-exiting-action'), '收藏照片')
      assert.equal(await page.locator('html').getAttribute('data-exit-wash'), 'false')
    }
    await expect(card('menu').getByLabel('已收藏')).toHaveCount(1)
    if (!touch) {
      await expect(more).toBeFocused()
      const face = more.locator('.eu-photo-more-face')
      await more.hover()
      await expect(face).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      const target = await more.boundingBox()
      assert(target && target.width >= 44 && target.height >= 44)
      assert.equal(await face.evaluate(el => el.offsetWidth), 32)
      // Compare the three centres to the painted face, not to one another
      // alone. A correctly spaced glyph can still drift as a whole.
      const centered = open => face.evaluate((el, open) => {
        const base = el.getBoundingClientRect()
        const bars = [...el.querySelectorAll('rect')]
        return bars.length === 3 && bars.every((bar, index) => {
          const r = bar.getBoundingClientRect()
          const x = r.left + r.width / 2 - base.left - base.width / 2
          const y = r.top + r.height / 2 - base.top - base.height / 2
          const offset = (index - 1) * 5
          return Math.abs(x - (open ? 0 : offset)) < .1 && Math.abs(y - (open ? offset : 0)) < .1 &&
            Math.abs(r.width - (open ? 14 : 3)) < .1 && Math.abs(r.height - (open ? 2 : 3)) < .1
        })
      }, open)
      await page.mouse.down()
      await contained()
      // Opening the menu can remove :active before the mouse is released.
      const faceWidth = () => face.evaluate(el => el.getBoundingClientRect().width)
      if (skin === 'glass') await expect.poll(faceWidth).toBeCloseTo(32 * 1.018, 1)
      else await expect.poll(faceWidth).toBeLessThan(31.9)
      await page.mouse.up()
      await expect.poll(() => centered(true)).toBe(true)
      // A hovered command can keep DOM focus in the panel padding.
      // Do not paint a stale pointer highlight or revive it during exit.
      const command = popup.locator('.eu-command').first()
      await command.evaluate(el => {
        el.dataset.washes = '0'
        el.addEventListener('transitionrun', event => {
          if (event.pseudoElement === '::before' && event.propertyName === 'background-color')
            el.dataset.washes = String(Number(el.dataset.washes) + 1)
        })
      })
      await command.hover()
      await expect(command).toBeFocused()
      const wash = () => command.evaluate(el => getComputedStyle(el, '::before').backgroundColor)
      await expect.poll(wash).not.toBe('rgba(0, 0, 0, 0)')
      await expect(command).toHaveAttribute('data-washes', '1')
      await command.evaluate(el => Promise.allSettled(el.getAnimations({ subtree: true }).map(a => a.finished)))
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2)
      await expect(command).toHaveAttribute('data-washes', '2')
      await expect.poll(wash).toBe('rgba(0, 0, 0, 0)')
      // The overlay receives this outside click. The trigger under it must
      // not light up again simply because the overlay leaves the hit test.
      await page.mouse.down()
      await expect.poll(faceWidth).toBeLessThan(31.9)
      await page.mouse.move(target.x - 6, target.y)
      await expect(more).not.toHaveAttribute('data-held')
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2)
      await expect(more).toHaveAttribute('data-held', '')
      await page.mouse.up()
      await expect(more).not.toHaveAttribute('data-held')
      await expect(popup).toHaveCount(0)
      await expect(more).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(face).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect.poll(() => centered(false)).toBe(true)
      await area.click({ button: 'right', position: { x: 8, y: 18 } })
      await contained()
      await expect(page.getByRole('menuitem', { name: '取消收藏' })).toBeFocused()
      await page.keyboard.press('End')
      await expect(page.getByRole('menuitem', { name: '置顶照片' })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(area).toBeFocused()
      await area.press('Shift+F10')
      await contained()
      await page.keyboard.press('Enter')
      await expect(popup).toHaveCount(0)
      await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)

      // A locally scrolled context can also be partway through a scale
      // transition. The anchor must stay under the pointer in viewport space.
      const original = await area.evaluate(el => {
        const img = el.querySelector('img')
        const before = [el.style.cssText, img.style.cssText]
        Object.assign(el.style, { overflow: 'auto', height: '142px', transform: 'scale(.85)', border: '2px solid transparent' })
        Object.assign(img.style, { width: '200%', maxWidth: 'none', height: '290px' })
        el.scrollTo({ left: 42, top: 70, behavior: 'instant' })
        return before
      })
      const hit = await area.boundingBox()
      const x = Math.round(hit.x + 34), y = Math.round(hit.y + 49)
      await page.mouse.click(x, y, { button: 'right' })
      await contained()
      const point = await card('menu').locator('.eu-context-point').boundingBox()
      assert(Math.abs(point.x - x) <= 1.5 && Math.abs(point.y - y) <= 1.5, JSON.stringify({ x, y, point }))
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await area.evaluate((el, [box, image]) => {
        el.style.cssText = box
        el.querySelector('img').style.cssText = image
      }, original)

      // Keep the opener and menu in the same viewport. Hovering a command
      // near the fold can otherwise scroll its opener out of the window.
      await more.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      // Press, cross to a sibling, leave the list, re-enter and release.
      // Both themes move the content with its wash while keeping the hit target still.
      await more.click()
      await contained()
      const rows = popup.getByRole('menuitem')
      const held = index => rows.evaluateAll((items, { active, glass }) => items.length === 2 && items.every((row, i) => {
        const face = row.querySelector('.eu-command-content')
        if (row.hasAttribute('data-held') !== (i === active)) return false
        if (glass && row.hasAttribute('data-dk-glass-contact') !== (i === active)) return false
        const scale = i !== active ? 1 : glass ? 1.012 : .975
        if (glass && i === active && getComputedStyle(row, '::before').translate !== getComputedStyle(face).translate) return false
        const wash = parseFloat(getComputedStyle(row, '::before').scale) || 1
        const panel = row.closest('.eu-collection-popup')
        const zoom = glass ? parseFloat(getComputedStyle(panel).scale) || 1 : 1
        const width = row.getBoundingClientRect().width * zoom
        return row.offsetHeight >= 44 && Math.abs(wash - scale) < .001 &&
          Math.abs(face.getBoundingClientRect().width / width - scale) < .001
      }), { active: index, glass: skin === 'glass' })
      async function pullMenu() {
        const first = rows.first()
        // The .98 opening transform temporarily changes the measured width.
        // Compare both hit boxes at the same magnification.
        await expect(popup).toHaveCSS('transform', 'none')
        const box = await first.boundingBox()
        const y = box.y + box.height / 2
        // Cross the edge in one event. The panel takes the pull even
        // when no intermediate move landed in its padding.
        await page.mouse.move(box.x - 64, y - 72)
        await expect(popup).toHaveAttribute('data-dk-glass-contact', '')
        await expect.poll(() => held(-1)).toBe(true)
        await expect.poll(() => popup.evaluate(el => {
          const s = getComputedStyle(el)
          return parseFloat(s.scale) > 1.016 && parseFloat(s.translate) < -1
        })).toBe(true)
        // The inverse hit transform extends past the top and left edges.
        // It must not create a scroll range on either axis.
        assert(await popup.evaluate(el => [el, el.querySelector('.eu-commands')].every(node => {
          const style = getComputedStyle(node)
          return (style.overflowX === 'clip' || node.scrollWidth <= node.clientWidth) &&
            (style.overflowY === 'clip' || node.scrollHeight <= node.clientHeight)
        })), 'Dragging the glass menu exposed a scrollbar')
        const hit = await first.boundingBox()
        const face = await first.locator('.eu-command-content').boundingBox()
        assert(Math.abs(hit.x - box.x) < .5 && Math.abs(hit.width - box.width) < .5)
        assert(face.x < hit.x - 1 && face.width > hit.width + 1)
        await expect(more).not.toHaveAttribute('data-dk-glass-contact', '')
      }
      await rows.first().hover()
      await page.mouse.down()
      await expect.poll(() => held(0)).toBe(true)
      if (skin === 'glass') {
        await expect(popup).not.toHaveAttribute('data-dk-glass-motion', '')
        const box = await rows.first().boundingBox()
        await page.mouse.move(box.x + box.width / 2 - 28, box.y + box.height / 2)
        await expect.poll(() => rows.first().locator('.eu-command-content').evaluate(el =>
          parseFloat(getComputedStyle(el).translate))).toBeLessThan(-.5)
        await expect.poll(() => held(0)).toBe(true)
      }
      await rows.last().hover()
      await expect.poll(() => held(1)).toBe(true)
      await popup.hover({ position: { x: 3, y: 20 } })
      await expect.poll(() => held(-1)).toBe(true)
      if (skin === 'glass') await pullMenu()
      await rows.last().hover()
      await expect.poll(() => held(1)).toBe(true)
      await page.mouse.up()
      await expect(popup).toHaveCount(0)
      await expect(card('menu').getByLabel('已置顶')).toHaveCount(1)
      await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
      // A press can also start on the opener. Its glass spring must yield
      // before the enclosing card can capture the pointer.
      await more.hover()
      await page.mouse.down()
      await contained()
      if (skin === 'glass') {
        await expect(more).toHaveAttribute('data-dk-glass-contact', '')
        await rows.first().hover()
        await expect.poll(() => held(0)).toBe(true)
        await pullMenu()
        const box = await more.boundingBox()
        assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height)
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await expect(more).toHaveAttribute('data-dk-glass-contact', '')
        await expect.poll(() => held(-1)).toBe(true)
      }
      await rows.last().hover()
      await expect.poll(() => held(1)).toBe(true)
      if (skin === 'glass') {
        // A portal owns its own light. Merely hovering it also lights the
        // sheen, so check the contact spread as well as its clipping plane.
        await expect.poll(() => popup.evaluate(el => {
          const light = el.closest('[data-dk-theme]').querySelector(':scope > .dk-light-overlay .dk-light-clip[data-on]')
          return !!light && Math.abs(light.offsetWidth - el.getBoundingClientRect().width) < 2 &&
            Number(getComputedStyle(light.querySelector('.dk-light-spread')).opacity) > .5
        })).toBe(true)
      }
      await page.mouse.up()
      await expect(popup).toHaveCount(0)
      await expect(card('menu').getByLabel('已置顶')).toHaveCount(0)
      if (skin === 'glass') {
        // Expansion must not move the first action under a stationary
        // pointer on the right edge, even after its spring settles.
        await more.hover()
        await page.mouse.down()
        await contained()
        await rows.first().hover()
        await expect.poll(() => held(0)).toBe(true)
        const hit = await rows.first().boundingBox()
        await page.mouse.move(hit.x + hit.width + 1, hit.y + hit.height / 2)
        await expect.poll(() => popup.evaluate(el => parseFloat(getComputedStyle(el).scale))).toBeCloseTo(1.018, 3)
        await expect.poll(() => held(-1)).toBe(true)
        await page.mouse.up()
        await expect(page.locator('.eu-collection-popup[data-dk-glass-motion]')).toHaveCount(0)
        if (await popup.isVisible()) await page.keyboard.press('Escape')
        await expect(popup).toHaveCount(0)
        await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
        await expect(card('menu').getByLabel('已置顶')).toHaveCount(0)
      }
      // A window exit, unlike a menu exit, ends the press. Returning with
      // the button still down must not resurrect just the CSS shrink.
      await more.hover()
      await page.mouse.down()
      await contained()
      await expect(more).toHaveAttribute('data-held', '')
      const opener = await more.boundingBox()
      const openerY = opener.y + opener.height / 2
      await page.mouse.move(-16, openerY)
      await expect(more).not.toHaveAttribute('data-held')
      await page.mouse.move(opener.x + opener.width / 2, openerY)
      await expect(more).not.toHaveAttribute('data-held')
      await expect(more).not.toHaveAttribute('data-dk-glass-contact')
      await rows.first().hover()
      await expect(rows.first()).not.toHaveAttribute('data-held')
      await page.mouse.up()
      await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
      if (await popup.isVisible()) await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
    }
    const table = card('table').getByRole('table', { name: '影集列表' })
    const count = table.getByRole('button', { name: '张数' })
    const first = table.locator('tbody tr').first()
    const all = table.getByLabel('选择全部可用行')
    await expect(all).toHaveJSProperty('indeterminate', true)
    await expect(all.locator('+ span')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(table.locator('th[aria-sort=ascending]')).toHaveText('影集')
    await expect(table.locator('th:not([aria-sort]) .eu-column-sort svg')).toHaveCount(0)
    // Put the header and first row just inside the viewport. The selected
    // row travels below the fold and must not disappear on the first frame.
    if (!touch) await table.evaluate(node => window.scrollBy({
      top: node.getBoundingClientRect().top - (window.innerHeight - 100), behavior: 'instant',
    }))
    // Sample committed row movement before a slow renderer can finish the transition.
    await table.evaluate(node => {
      const observer = new MutationObserver(() => {
        observer.disconnect()
        const rows = Array.from(node.tBodies[0].rows)
        const moves = rows.flatMap(row => row.getAnimations().filter(animation =>
          animation.effect.getKeyframes().some(frame => frame.transform?.includes('translateY'))))
        node.movingRows = moves.length
        // Seek the real sort animation, independent of screenshot/CI timing.
        // A row is 45px tall and its single line of text is about 20px tall.
        node.readable = true
        if (!moves.length) return
        // Even one-row moves must respond within the first two frames.
        for (const move of moves) {
          move.currentTime = 0
          const start = move.effect.target.getBoundingClientRect().top
          move.currentTime = 32
          if (Math.abs(move.effect.target.getBoundingClientRect().top - start) < 1) node.readable = false
        }
        for (let ms = 0; ms <= 305; ms += 10) {
          for (const move of moves) move.currentTime = ms
          const tops = rows.filter(row => Number(getComputedStyle(row).opacity) > .08)
            .map(row => row.getBoundingClientRect().top).sort((a, b) => a - b)
          const visible = rows.some(row => Number(getComputedStyle(row).opacity) > .8)
          if (!visible || tops.some((top, i) => i && top - tops[i - 1] < 20)) node.readable = false
        }
        for (const move of moves) move.currentTime = 0
      })
      observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-sort'] })
    })
    await click(count)
    await expect(first).toHaveText('街景32')
    const movingRows = await table.evaluate(node => node.movingRows)
    if (touch) assert.equal(movingRows, 0)
    else {
      assert.equal(movingRows, 4)
      assert(await table.evaluate(node => node.readable), 'sorting eclipsed or stacked row labels')
    }
    await expect(table.locator('[aria-sort]')).toHaveAttribute('aria-sort', 'descending')
    await click(count)
    await expect(first).toHaveText('海岸7')
    await expect(table.locator('[aria-sort]')).toHaveAttribute('aria-sort', 'ascending')
    await click(count)
    await expect(first).toHaveText('街景32')
    await expect(table.locator('th[aria-sort=descending] .eu-column-sort svg')).toHaveCount(1)
    await expect(table.locator('th:not([aria-sort]) .eu-column-sort svg')).toHaveCount(0)
    await expect(table.getByLabel('选择海岸')).toBeChecked()
    await table.evaluate(node => {
      const ticks = Array.from(node.querySelectorAll('input:not(:checked) + span path'))
      const offset = el => parseFloat(getComputedStyle(el).strokeDashoffset)
      node.strokes = ticks.map(offset)
      const observer = new MutationObserver(() => {
        observer.disconnect()
        node.drawing = ticks.map(tick => {
          const draw = tick.getAnimations().find(move => move.transitionProperty === 'stroke-dashoffset')
          if (!draw) return null
          draw.currentTime = 85
          const middle = offset(tick)
          draw.finish()
          return middle
        })
      })
      observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['data-selected'] })
    })
    await click(all)
    await expect(table.locator('tbody input:checked')).toHaveCount(4)
    const { strokes, drawing } = await table.evaluate(({ strokes, drawing }) => ({ strokes, drawing }))
    assert.equal(strokes.length, 4)
    for (const [i, middle] of drawing.entries()) {
      if (touch) assert.equal(middle, null)
      else assert(middle > 0 && middle < strokes[i], JSON.stringify(drawing))
    }
    await click(all)
    await expect(table.locator('tbody input:checked')).toHaveCount(0)
    await click(first.locator('td').nth(1))
    await expect(table.getByLabel('选择街景')).toBeChecked()
    if (!touch) {
      await expect(table.getByLabel('选择街景')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(table.getByLabel('选择山野')).toBeFocused()
    }
    await click(table.getByLabel('选择街景'))
    await expect(table.locator('tbody input:checked')).toHaveCount(0)
    const dates = card('dates')
    const launch = dates.locator('.eu-date-open')
    // On narrow fields the centre of the full trigger is a date segment.
    const calendarIcon = launch.locator('svg')
    const parts = dates.locator('.eu-date-part[role=spinbutton]')
    assert.deepEqual(await parts.evaluateAll(nodes => nodes.map(el => el.offsetHeight >= 44 && el.offsetWidth >= 28)),
      [true, true, true])
    const field = dates.locator('.eu-date-control')
    // Numeric values must not resize the editing face or push a separator.
    // Use local coordinates so a glass press moving the field is immaterial.
    const dateSlots = () => field.locator('.eu-date-part').evaluateAll(nodes =>
      nodes.map(node => {
        const slot = node.closest('.eu-date-slot') ?? node
        return [slot.offsetLeft, slot.offsetWidth]
      }))
    const slots = await dateSlots()
    await field.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const box = await field.boundingBox()
    for (const dy of [6, 18]) {
      const y = box.y + box.height + dy
      if (touch) await page.touchscreen.tap(box.x + 18, y)
      else await page.mouse.click(box.x + 18, y)
      await expect(parts.first()).not.toBeFocused()
    }
    const restingEdge = await field.evaluate(el => getComputedStyle(el).boxShadow)
    // Blank padding and date separators belong to the calendar trigger.
    const slash = await field.locator('[data-type=literal]').first().boundingBox()
    for (const [x, y] of [[box.x + 4, box.y + 22], [slash.x + slash.width / 2, slash.y + slash.height / 2],
      [box.x + 24, box.y + 4]]) {
      if (touch) await page.touchscreen.tap(x, y)
      else await page.mouse.click(x, y)
      await contained()
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
    }
    await click(parts.last())
    await expect(parts.last()).toBeFocused()
    await expect(popup).toHaveCount(0)
    if (!touch) {
      // Sample a real 10 → 11 at mid-fade before a slow browser can finish it.
      const dayPart = parts.last()
      await page.keyboard.type('10')
      await expect(dayPart).toHaveAttribute('aria-valuenow', '10')
      const ink = field.locator('.eu-date-ink').last()
      await expect(ink.locator(':scope > span')).toHaveCount(0)
      await ink.evaluate(el => {
        const observer = new MutationObserver(() => {
          if (!el.childElementCount) return
          observer.disconnect()
          const moves = el.getAnimations({ subtree: true })
          for (const move of moves) {
            move.pause()
            move.currentTime = Number(move.effect.getTiming().duration) / 2
          }
        })
        observer.observe(el, { childList: true })
      })
      await page.keyboard.press('ArrowUp')
      await expect(dayPart).toHaveAttribute('aria-valuenow', '11')
      const sample = await ink.evaluate(el => {
        const [old, next] = el.children
        const [fixed, outgoing] = old.children
        const [kept, incoming] = next.children
        const alpha = glyph => Number(getComputedStyle(glyph).opacity)
        const left = glyph => glyph.getBoundingClientRect().left
        const mid = [alpha(kept), alpha(outgoing), alpha(incoming)]
        const x = left(kept)
        const start = left(fixed)
        for (const move of el.getAnimations({ subtree: true })) move.finish()
        return { mid, start, x, end: left(kept) }
      })
      assert.equal(sample.mid[0], 1)
      assert(sample.mid.slice(1).every(v => Math.abs(v - .5) < .02), JSON.stringify(sample))
      if (Math.abs(sample.start - sample.end) > .5)
        assert((sample.x - sample.start) * (sample.x - sample.end) < 0, JSON.stringify(sample))
      // Interrupt each blend mid-flight, including a reversal. No stale
      // layers, dimmed tens or blank units even when events outpace frames.
      await page.keyboard.type('20')
      await expect(dayPart).toHaveAttribute('aria-valuenow', '20')
      await expect(ink.locator(':scope > span')).toHaveCount(0)
      await ink.evaluate(el => {
        const observer = new MutationObserver(() => {
          const moves = el.getAnimations({ subtree: true })
          for (const move of moves) {
            move.pause()
            move.currentTime = Number(move.effect.getTiming().duration) / 3
          }
        })
        observer.observe(el, { childList: true })
        el.stopSampling = () => {
          observer.disconnect()
          for (const move of el.getAnimations({ subtree: true })) move.finish()
          delete el.stopSampling
        }
      })
      for (const [index, key] of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown'].entries()) {
        await page.keyboard.press(key)
        const frame = await ink.evaluate(el => {
          const rows = Array.from(el.children)
          const alpha = digit => getComputedStyle(digit).visibility === 'hidden' ? 0 : Number(getComputedStyle(digit).opacity)
          return [rows.length, alpha(rows.at(-1).firstChild), rows.reduce((sum, row) => sum + alpha(row.lastChild), 0),
            alpha(rows.at(-1).lastChild)]
        })
        assert(frame[0] === 2 && frame[1] === 1 && Math.abs(frame[2] - 1) < .01, JSON.stringify(frame))
        if (index) assert(frame[3] > .5 && frame[3] < .94, 'expected a readable blend: ' + frame)
      }
      await ink.evaluate(el => el.stopSampling())
      await expect(dayPart).toHaveAttribute('aria-valuenow', '20')
      await expect(ink.locator(':scope > span')).toHaveCount(0)
      // Consecutive wheel packets can arrive before the browser paints.
      // The field and tear-off must follow each step without skipping the blend.
      const { steps, blends } = await dayPart.evaluate(el => {
        const layers = [el.nextElementSibling, el.closest('.eu-example-dates').querySelector('strong .eu-date-ink')]
        const alpha = glyph => Number(getComputedStyle(glyph).opacity)
        const steps = [-24, -16, -62, -51, -40, 11, 29, 51, 62, 40].map((deltaY, i) => {
          const before = el.getAttribute('aria-valuenow')
          const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY })
          Object.defineProperty(event, 'timeStamp', { value: 16 * i })
          el.dispatchEvent(event)
          const value = el.getAttribute('aria-valuenow')
          const readable = layers.every(layer => {
            if (value === before) return true
            const [old, next] = layer.children
            const digit = next?.lastElementChild
            return digit?.dataset.digit === value.at(-1) && old.lastElementChild.dataset.digit === before.at(-1) &&
              (i === 1 || (alpha(digit) >= .5 && alpha(digit) <= .68))
          })
          return event.defaultPrevented && readable ? Number(value) : null
        })
        const blends = layers.map(layer => {
          const moves = layer.getAnimations({ subtree: true })
          const frames = [0, 35, 75, 150].map(t => {
            for (const move of moves) {
              move.pause()
              move.currentTime = t
            }
            const [old, next] = layer.children
            return [alpha(next.firstElementChild), alpha(old.lastElementChild), alpha(next.lastElementChild)]
          })
          for (const move of moves) move.finish()
          return frames
        })
        return { steps, blends }
      })
      assert.deepEqual(steps, [20, 21, 22, 23, 24, 24, 23, 22, 21, 20])
      for (const frames of blends) {
        assert(frames.every(([tens, old, next]) => tens === 1 && Math.abs(old + next - 1) < .01), JSON.stringify(frames))
        const [a, b, c, end] = frames.map(frame => frame[2])
        assert(.5 <= a && a < b && b < .9 && b < c && c < end && end === 1, JSON.stringify(frames))
      }
      await expect(ink.locator(':scope > span')).toHaveCount(0)
      for (const day of ['12', '21', '31', '01', '18']) {
        await page.keyboard.type(day)
        await expect(parts.last()).toHaveAttribute('aria-valuenow', String(Number(day)))
        assert.deepEqual(await dateSlots(), slots)
        const shift = await parts.last().evaluate(el => {
          const text = document.createRange()
          text.selectNodeContents(el)
          const box = el.getBoundingClientRect(), ink = text.getBoundingClientRect()
          return ink.left + ink.width / 2 - (box.left + box.width / 2)
        })
        assert(Math.abs(shift) <= .5, 'day text left its slot centre: ' + shift)
      }
    }
    if (touch) await page.touchscreen.tap(6, 12)
    else await page.mouse.click(6, 12)
    await expect(parts.last()).not.toBeFocused()
    await expect(field).toHaveCSS('box-shadow', restingEdge)
    await click(calendarIcon)
    await contained()
    if (touch) await page.touchscreen.tap(6, 12)
    else await page.mouse.click(6, 12)
    await expect(popup).toHaveCount(0)
    await expect(launch).not.toHaveAttribute('data-focus-visible', 'true')
    await expect(field).toHaveCSS('box-shadow', restingEdge)
    await click(parts.first())
    await expect(parts.first()).toBeFocused()
    if (!touch) {
      await page.keyboard.press('Tab')
      await expect(parts.nth(1)).toBeFocused()
      assert.deepEqual(await dateSlots(), slots)
      await page.keyboard.press('ArrowDown')
      assert.deepEqual(await dateSlots(), slots)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-11-18')
      await page.keyboard.press('ArrowUp')
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
      await parts.nth(1).hover()
      await page.mouse.wheel(0, 100)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-11-18')
      await page.mouse.wheel(0, -100)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
    }
    // The gap after the last segment and the trailing icon share a trigger.
    assert((await launch.boundingBox()).width > 44)
    await click(calendarIcon)
    await contained()
    const selected = popup.locator('.eu-day[data-selected]')
    await expect(selected).toHaveText('18')
    const heading = popup.locator('.eu-month-title')
    const options = popup.locator('.eu-month-options button')
    await expect(selected).toHaveAttribute('data-today', 'true')
    assert.equal(await selected.locator('span').evaluate(el => getComputedStyle(el, '::after').width), '4px')
    await expect(heading.locator('svg')).toHaveCount(0)
    const heightBefore = await popup.evaluate(el => el.offsetHeight)
    if (!touch) {
      await heading.hover()
      await popup.evaluate(el => {
        const original = el.querySelector('.eu-day[data-selected]').getBoundingClientRect()
        const observer = new MutationObserver(() => {
          const tile = el.querySelector('[data-departing]')
          if (!tile) return
          observer.disconnect()
          const animation = tile.getAnimations()[0]
          el.departure = [0, 65].map(ms => {
            animation.currentTime = ms
            const rect = tile.getBoundingClientRect()
            return [rect.left - original.left, rect.top - original.top]
          })
          animation.currentTime = 0
        })
        observer.observe(el, { subtree: true, childList: true })
      })
      await page.mouse.wheel(0, 100)
      await expect(heading).toHaveText('2027年1月')
      const departure = await popup.evaluate(el => el.departure)
      assert(departure?.every(([, y]) => Math.abs(y) < 1) && departure[1][0] < -1, JSON.stringify(departure))
      await page.mouse.wheel(0, -100)
      await expect(heading).toHaveText('2026年12月')
      await heading.press('Enter')
      await expect(options.last()).toBeFocused()
      await page.keyboard.press('ArrowLeft')
      await expect(options.nth(10)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(heading).toBeFocused()
      await expect(selected).toHaveText('18')
    }
    // Capture each direction from rest. The inert day grid stays mounted while
    // the year is open, so wait for the actual view change before seeking.
    async function changeView(trigger, folding) {
      await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
      await popup.evaluate((el, folding) => {
        el.reveal = null
        const observer = new MutationObserver(() => {
          const grid = el.querySelector('.eu-month-grid')
          if (!grid || !!grid.closest('[inert]') !== folding) return
          observer.disconnect()
          const edge = el.querySelector('.eu-month-edge')
          if (!edge) { el.reveal = 'instant'; return }
          const label = el.querySelector(folding ? '.eu-month-options [aria-pressed=true] span' : '[data-part=month]')
          const moves = el.getAnimations({ subtree: true })
          el.reveal = [0, 150, 340].map(ms => {
            for (const animation of moves) animation.currentTime = ms
            return [edge.getBoundingClientRect().width, label.getBoundingClientRect().top, Number(getComputedStyle(grid).opacity)]
          })
          for (const animation of moves) animation.finish()
        })
        observer.observe(el, { childList: true, subtree: true })
      }, folding)
      await click(trigger)
      await expect(heading).toHaveText(folding ? '2026年' : '2026年12月')
      const frames = await popup.evaluate(el => el.reveal)
      if (touch) return assert.equal(frames, 'instant')
      assert(Array.isArray(frames), 'missing title or current-month transition')
      if (folding) frames.reverse()
      for (let i = 1; i < frames.length; i++) {
        const [width, y, opacity] = frames[i]
        assert(width > frames[i - 1][0] && y < frames[i - 1][1] && opacity > frames[i - 1][2], JSON.stringify(frames))
      }
    }
    await changeView(heading, true)
    await expect(options).toHaveCount(12)
    assert(Math.abs(heightBefore - await popup.evaluate(el => el.offsetHeight)) <= 1)
    await changeView(heading, false)
    await changeView(heading, true)
    await changeView(options.last(), false)
    await click(heading)
    await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
    if (!touch) {
      // Pause a real click half-way so even a slow compositor has to hand
      // the next click to the still visible months, never the days below.
      const cursor = popup.locator('.eu-month-cursor')
      const freeze = async ms => {
        await popup.evaluate((root, ms) => {
          const observer = new MutationObserver(() => {
            const marker = root.querySelector('.eu-month-cursor')
            if (!marker || marker === root.marker) return
            observer.disconnect()
            root.marker = marker
            const flight = marker.getAnimations()[0]
            flight.pause()
            flight.currentTime = ms
          })
          observer.observe(root, { childList: true, subtree: true })
        }, ms)
      }
      await freeze(45)
      await options.nth(10).click()
      const before = await cursor.boundingBox()
      const left = async index => (await options.nth(index).boundingBox()).x
      assert(before && before.x > await left(10) + 4 && before.x < await left(11) + 4)
      await freeze(0)
      await options.nth(9).click()
      const after = await cursor.boundingBox()
      assert(after && Math.abs(after.x - before.x) < 1, 'month movement restarted from rest')
      await expect(popup.locator('.eu-day-view')).toHaveAttribute('inert', '')
      await cursor.evaluate(el => el.getAnimations()[0].play())
      await expect(heading).toHaveText('2026年10月')
      await expect(cursor).toHaveCount(0)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
      await heading.click()
      await expect(options).toHaveCount(12)
      await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
      await freeze(55)
      await options.nth(10).click()
      await page.keyboard.press('Escape')
      await expect(cursor).toHaveCount(0)
      await expect(heading).toHaveText('2026年10月')
      await heading.click()
      await options.last().click()
      await expect(heading).toHaveText('2026年12月')
      await heading.click()
      await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
    }
    await options.last().evaluate(el => {
      const observer = new MutationObserver(() => {
        observer.disconnect()
        const label = el.querySelector('span')
        const slide = label.getAnimations().find(a => a.effect.getKeyframes().some(k => k.translate))
        if (!slide) return
        slide.currentTime = 90
        el.travel = label.getBoundingClientRect().left - el.getBoundingClientRect().left - el.clientLeft
        slide.currentTime = 0
      })
      observer.observe(el, { attributes: true, attributeFilter: ['aria-pressed'] })
    })
    await click(popup.locator('.eu-month-header button').last())
    await expect(heading).toHaveText('2027年')
    const travel = await options.last().evaluate(el => el.travel)
    if (touch) assert.equal(travel, undefined)
    else assert(travel < -3, String(travel))
    await click(options.nth(1))
    await expect(heading).toHaveText('2027年2月')
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
    await click(heading)
    await click(popup.locator('.eu-month-header button').first())
    await click(options.last())
    await expect(heading).toHaveText('2026年12月')
    if (touch) await click(popup.locator('.eu-day').filter({ hasText: /^19$/ }))
    else {
      await expect(selected).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
    }
    await expect(popup).toHaveCount(0)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-19')
    await click(calendarIcon)
    await expect(popup).toBeVisible()
    await popup.evaluate(el => {
      const observer = new MutationObserver(() => {
        if (!el.isConnected || !el.hasAttribute('data-exiting')) return
        const day = el.querySelector('[data-day-slide]')
        if (!day) return
        observer.disconnect()
        document.documentElement.dataset.dayTravel = day.style.getPropertyValue('--eu-day-x')
      })
      observer.observe(el, { attributes: true, subtree: true })
    })
    await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^16$/ }))
    await expect(popup).toHaveCount(0)
    const distance = await page.locator('html').getAttribute('data-day-travel')
    if (touch) assert.equal(distance, null)
    else assert(parseFloat(distance) > 60, 'selection did not travel to the 16th')
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-16')
    await click(calendarIcon)
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(launch).toBeFocused()
    await expect(launch).toHaveAttribute('data-focus-visible', 'true')
    // A newly mounted gallery example starts at local today, including a
    // leap day. The existing field retains the user's own selection.
    await page.clock.setFixedTime(new Date('2028-02-28T17:00:00Z'))
    await click(dates.locator('footer button'))
    const modal = page.getByRole('dialog', { name: '日历与日期选择', exact: true })
    const month = modal.locator('.eu-calendar')
    await expect(month.locator('[data-selected]')).toHaveText('29')
    await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-02-29')
    await click(month.locator('.eu-month-header button').last())
    await expect(month.locator('.eu-month-header')).toContainText('2028年3月')
    await click(month.locator('.eu-day').filter({ hasText: /^12$/ }))
    await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-03-12')
    if (!touch) {
      // Freeze the inline selection between cells and turn back before it
      // arrives. Compare the painted pseudo-element, not the cell positions.
      await month.evaluate(grid => {
        grid.handoff = []
        const observer = new MutationObserver(() => {
          const span = grid.querySelector('[data-day-slide]')
          const slide = span?.getAnimations({ subtree: true }).find(a => a.animationName === 'eu-day-slide')
          if (!slide) return
          slide.pause()
          slide.currentTime = grid.handoff.length ? 0 : 58
          const rect = span.getBoundingClientRect()
          const style = getComputedStyle(span, '::before')
          const matrix = new DOMMatrixReadOnly(style.transform)
          grid.handoff.push([rect.left + matrix.m41, rect.top + matrix.m42, Number(style.opacity)])
          if (grid.handoff.length === 2) {
            observer.disconnect()
            slide.play()
          }
        })
        observer.observe(grid, { subtree: true, attributes: true, attributeFilter: ['data-day-slide'] })
      })
      for (const day of ['14', '12']) {
        await month.locator('.eu-day:not([data-outside-month])').filter({ hasText: new RegExp('^' + day + '$') }).click()
      }
      const [from, to] = await month.evaluate(el => el.handoff)
      assert(from && to && Math.hypot(from[0] - to[0], from[1] - to[1]) < 1 &&
        Math.abs(from[2] - to[2]) < .02, JSON.stringify({ from, to }))
      await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-03-12')
    }
    await click(modal.locator('.eu-date-open svg'))
    await contained()
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
    await expect(modal).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-16')
    if (!touch) {
      await page.setViewportSize({ width: 390, height: 420 })
      await launch.evaluate(node => node.scrollIntoView({ block: 'center' }))
      await click(calendarIcon)
      await contained()
      const height = () => popup.evaluate(el => el.clientHeight)
      const before = await height()
      // Move from five weeks in December to six in May (zh-CN).
      for (let i = 0; i < 5; i++) await click(popup.locator('.eu-month-header button').last())
      await expect(popup.locator('.eu-month-header')).toContainText('2027年5月')
      assert(Math.abs(before - await height()) <= 1)
      assert(await popup.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
      await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^31$/ }))
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-31')
      await expect(popup).toHaveCount(0)
      // Reverse before the first paint, then after entry has started.
      // The moving day must be painted and the whole popup must unmount.
      for (const [day, delay] of [['28', 0], ['29', 80]]) {
        await launch.evaluate((button, { day, delay }) => {
          button.travelled = false
          const observer = new MutationObserver(() => {
            const panel = document.querySelector('.eu-collection-popup')
            const cells = panel?.querySelectorAll('.eu-day:not([data-outside-month])')
            const next = cells && [...cells].find(el => el.textContent === day)
            if (!next) return
            observer.disconnect()
            panel.addEventListener('animationstart', event => {
              if (event.animationName === 'eu-day-slide') button.travelled = true
            })
            if (delay) setTimeout(() => next.click(), delay)
            else next.click()
          })
          observer.observe(document.body, { childList: true, subtree: true })
        }, { day, delay })
        await click(calendarIcon)
        await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-' + day)
        await expect(popup).toHaveCount(0)
        assert(await launch.evaluate(button => button.travelled && !button.closest('[inert]')),
          'early pick did not animate or release the background after ' + delay + 'ms')
      }
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    return { skin, touch, actions: true, table: true, movingRows, dates: true }
  } finally { await page.close() }
}
