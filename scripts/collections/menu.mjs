import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { holdExit, resumePopup } from './popup.mjs'

export async function checkActionMenu({ page, skin, touch, card, click, popup, contained, more }) {
  const area = card('menu').getByRole('group', { name: '照片操作' })
  if (touch) await click(more)
  else {
    await area.scrollIntoViewIfNeeded()
    await area.focus()
    await page.keyboard.press('Tab')
    await expect(more).toBeFocused()
    if (skin === 'glass') {
      // Opening a menu intentionally moves focus into the popup while
      // the original key continues pressing the opener.
      const opener = card('menu').locator('.eu-photo-more')
      await page.keyboard.down('Space')
      try {
        await expect(popup.locator('[role=menu]:focus-within')).toHaveCount(1)
        await expect(opener).toHaveAttribute('data-dk-glass-contact', '')
      } finally { await page.keyboard.up('Space') }
      await expect(opener).not.toHaveAttribute('data-dk-glass-contact', '')
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(more).toBeFocused()
    }
    await page.keyboard.press('ArrowDown')
  }
  const favorite = page.getByRole('menuitem', { name: '收藏照片' })
  await contained()
  if (!touch) {
    await expect(favorite).toBeFocused()
    const pin = page.getByRole('menuitem', { name: '置顶照片' })
    // Freeze the first move before it reaches the second row. The reverse
    // move must start at that painted position, even across input methods.
    await popup.evaluate(el => {
      // Constrain one label so a handoff changes the height as well.
      const label = el.querySelector('.eu-command-content > span:last-child')
      label.style.inlineSize = '1.1em'
      el.washes = []
      const observer = new MutationObserver(() => {
        const row = el.querySelector('.eu-command[data-focused][data-follow]')
        const move = row?.getAnimations({ subtree: true }).find(a => a.animationName === 'eu-command-follow')
        if (!move || move.playState === 'paused') return
        move.pause()
        move.currentTime = el.washes.length ? 0 : 20
        const wash = getComputedStyle(row, '::before')
        const matrix = new DOMMatrixReadOnly(wash.transform)
        const center = row.offsetTop + row.offsetHeight / 2 + matrix.m42
        const height = parseFloat(wash.height) * matrix.m22
        const list = row.parentElement
        el.washes.push({ center, height, overflow: list.scrollHeight - list.clientHeight })
        if (el.washes.length === 2) {
          observer.disconnect()
          move.finish()
          label.style.removeProperty('inline-size')
        }
      })
      observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['data-focused', 'data-follow', 'data-focus-visible'] })
    })
    await pin.hover()
    await expect(pin).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(favorite).toBeFocused()
    const [from, to] = await popup.evaluate(el => el.washes)
    assert(from && to && Math.abs(to.center - from.center) < 1 && Math.abs(to.height - from.height) < 1 &&
      from.overflow <= 1 && to.overflow <= 1, JSON.stringify({ from, to }))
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
      return !!move
    })
    assert(!reentry, 'Re-entering a command replayed its old move')

    // Reuse a closing menu after moving focus with the keyboard. Restore
    // the active command without replaying its earlier handoff.
    await popup.hover({ position: { x: 3, y: 20 } })
    await holdExit(popup)
    await page.keyboard.press('ArrowDown')
    await expect(pin).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(favorite).toBeFocused()
    await page.keyboard.press('Escape')
    await resumePopup(popup, more)
    await expect(favorite).toBeFocused()
    await expect(popup.locator('[data-follow]')).toHaveCount(0)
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
    const initial = await more.boundingBox()
    assert(initial && initial.width >= 44 && initial.height >= 44)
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
    // Opening the popover or focusing a command can scroll the page. Aim
    // the underlay press at the current button, even after a layout shift.
    const target = await more.boundingBox()
    assert(target)
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2)
    await expect(command).toHaveAttribute('data-washes', '2')
    await expect.poll(wash).toBe('rgba(0, 0, 0, 0)')
    // The overlay receives this outside click. The trigger under it must
    // not light up again simply because the overlay leaves the hit test.
    await page.mouse.down()
    await expect(more).toHaveAttribute('data-held', '')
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
    // Simulate a narrower translation and a short window without changing
    // the gallery fixture. The entire label must belong to its own hit box.
    await popup.evaluate(el => {
      el.style.blockSize = '88px'
      for (const label of el.querySelectorAll('.eu-command-content > span:last-child')) {
        label.style.inlineSize = '2.1em'
      }
    })
    const inView = () => popup.evaluate(el => {
      const list = el.querySelector('[role=menu]')
      const view = list.getBoundingClientRect()
      if (list.scrollHeight <= list.clientHeight || list.scrollWidth > list.clientWidth) return false
      const row = document.activeElement
      if (!list.contains(row)) return false
      const box = row.getBoundingClientRect()
      const text = row.querySelector('.eu-command-content > span:last-child').getBoundingClientRect()
      return text.height > 30 && text.top >= box.top && text.bottom <= box.bottom &&
        box.top >= view.top - 1 && box.bottom <= view.bottom + 1
    })
    for (const [key, name] of [['End', '置顶照片'], ['Home', '取消收藏']]) {
      await page.keyboard.press(key)
      await expect(page.getByRole('menuitem', { name })).toBeFocused()
      await expect.poll(inView).toBe(true)
    }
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
    const anchor = card('menu').locator('.eu-context-point')
    const point = await anchor.boundingBox()
    assert(Math.abs(point.x - x) <= 1.5 && Math.abs(point.y - y) <= 1.5, JSON.stringify({ x, y, point }))
    // A second right click in the portalled list must not relocate the
    // anchor. The jump would otherwise appear on the next reposition.
    const localPoint = () => anchor.evaluate(node => [node.offsetLeft, node.offsetTop])
    const before = await localPoint()
    await popup.getByRole('menuitem').last().click({ button: 'right' })
    await expect(popup.getByRole('menuitem')).toHaveCount(2)
    assert.deepEqual(await localPoint(), before)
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
    // A locator hover can scroll the page to expose a clipped command
    // during entry. Use viewport coordinates throughout the held drag.
    const moveTo = async (target, x, y) => {
      const box = await target.boundingBox()
      assert(box)
      const left = box.x + (x ?? box.width / 2)
      const top = box.y + (y ?? box.height / 2)
      const viewport = page.viewportSize()
      assert(left >= 0 && left < viewport.width && top >= 0 && top < viewport.height)
      await page.mouse.move(left, top)
    }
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
      // The press may already be moving between rows while the popup
      // scales from .98 to 1. Compare the hit map at the same entry scale.
      // The drag itself uses the separate scale and translate properties.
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
      assert(Math.abs(hit.x - box.x) < .5 && Math.abs(hit.width - box.width) < .5, JSON.stringify({ box, hit, face }))
      assert(face.x < hit.x - 1 && face.width > hit.width + 1)
      await expect(more).not.toHaveAttribute('data-dk-glass-contact', '')
    }
    await moveTo(rows.first())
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
    await moveTo(rows.last())
    await expect.poll(() => held(1)).toBe(true)
    await moveTo(popup, 3, 20)
    await expect.poll(() => held(-1)).toBe(true)
    if (skin === 'glass') await pullMenu()
    await moveTo(rows.last())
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
      const scroll = await page.evaluate(() => window.scrollY)
      await moveTo(rows.first())
      await expect.poll(() => held(0)).toBe(true)
      await pullMenu()
      assert.equal(await page.evaluate(() => window.scrollY), scroll, 'dragging a command scrolled the document')
      const box = await more.boundingBox()
      assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height)
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await expect(more).toHaveAttribute('data-dk-glass-contact', '')
      await expect.poll(() => held(-1)).toBe(true)
    }
    await moveTo(rows.last())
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
      await moveTo(rows.first())
      await expect.poll(() => held(0)).toBe(true)
      // Measure the final gutter. During entry the popup still grows
      // by more than the one-pixel distance tested here.
      await popup.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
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
    // A layout change can move the list under a still pointer between
    // down and up. Only a physical move should transfer a press, even
    // if the popup itself shifts away and back to the same command.
    for (const shift of ['gap', 'scroll', 'popup']) {
      const gap = shift === 'gap'
      if (gap) {
        await more.hover()
        await page.mouse.down()
      } else await more.click()
      await contained()
      await popup.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
      if (shift === 'scroll') await popup.getByRole('menu').evaluate(list => {
        list.style.overflow = 'auto'
        list.style.height = (list.firstElementChild.offsetHeight + 8) + 'px'
      })
      await moveTo(rows.first())
      if (!gap) await page.mouse.down()
      await expect.poll(() => held(0)).toBe(true)
      const item = await rows.first().boundingBox()
      const x = item.x + (gap ? item.width + 3 : item.width / 2)
      const y = item.y + item.height / 2
      if (gap) {
        await page.mouse.move(x, y)
        await expect.poll(() => held(-1)).toBe(true)
      }
      const shifted = await rows.evaluateAll(([first, last], { x, y, gap, shift }) => {
        const list = first.parentElement
        const before = document.elementFromPoint(x, y)
        if (gap) Object.assign(list.style, { position: 'relative', left: '7px' })
        else if (shift === 'scroll') list.scrollTop = last.offsetTop - first.offsetTop
        else {
          const dy = first.getBoundingClientRect().top - last.getBoundingClientRect().top
          list.closest('.eu-collection-popup').style.setProperty('translate', '0 ' + dy + 'px', 'important')
        }
        return (gap ? !first.contains(before) : first.contains(before)) &&
          (gap ? first : last).contains(document.elementFromPoint(x, y))
      }, { x, y, gap, shift })
      assert(shifted, 'the command did not move across the pointer')
      await expect.poll(() => held(-1)).toBe(true)
      if (shift === 'popup') {
        const restored = await popup.evaluate(async (el, glass) => {
          el.style.removeProperty('translate')
          if (glass) return true
          // WebKit can replay the start scale for a single frame even
          // after the row has already reached its resting size.
          const row = el.querySelector('.eu-command')
          const content = row.querySelector('.eu-command-content')
          for (let i = 0; i < 4; i++) {
            await new Promise(requestAnimationFrame)
            const wash = parseFloat(getComputedStyle(row, '::before').scale) || 1
            const ink = content.getBoundingClientRect().width / row.getBoundingClientRect().width
            if (row.hasAttribute('data-held') || Math.min(ink, wash) < .998 || Math.abs(ink - wash) > .001) return false
          }
          return true
        }, skin === 'glass')
        assert(restored, 'returning menu must keep the released background, icon and text at rest')
        await expect.poll(() => rows.first().evaluate((el, point) =>
          el.contains(document.elementFromPoint(point.x, point.y)), { x, y })).toBe(true)
        assert(await held(-1), 'returning under the pointer must not rearm the command')
      }
      await page.mouse.up()
      if (await popup.isVisible()) await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
      await expect(card('menu').getByLabel('已置顶')).toHaveCount(0)
    }
    await more.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await more.hover()
    await page.mouse.down()
    await contained()
    await expect(more).toHaveAttribute('data-held', '')
    // A sibling can move the opener without scrolling or resizing.
    // Recheck the original position, then drag to its new position.
    const beforeShift = await more.boundingBox()
    const padding = await more.evaluate(button => {
      const row = button.parentElement
      const value = row.style.paddingInlineEnd
      row.style.paddingInlineEnd = '76px'
      return value
    })
    try {
      await expect(more).not.toHaveAttribute('data-held')
      await expect(more).not.toHaveAttribute('data-dk-glass-contact')
      const shifted = await more.boundingBox()
      assert(beforeShift.x - shifted.x > beforeShift.width)
      await page.mouse.move(beforeShift.x + beforeShift.width / 2 + 1, beforeShift.y + beforeShift.height / 2)
      await expect(more).not.toHaveAttribute('data-held')
      await moveTo(more)
      await expect(more).toHaveAttribute('data-held', '')
      if (skin === 'glass') await expect(more).toHaveAttribute('data-dk-glass-contact', '')
    } finally {
      await more.evaluate((button, value) => { button.parentElement.style.paddingInlineEnd = value }, padding)
    }
    await expect(more).not.toHaveAttribute('data-held')
    await moveTo(more)
    await expect(more).toHaveAttribute('data-held', '')
    // Scrolling should release the opener and allow the same drag to resume too.
    const beforeScroll = await more.boundingBox()
    await page.evaluate(() => window.scrollBy({ top: -66, behavior: 'instant' }))
    await expect(more).not.toHaveAttribute('data-held')
    await expect(more).not.toHaveAttribute('data-dk-glass-contact')
    const opener = await more.boundingBox()
    assert(opener.y - beforeScroll.y > beforeScroll.height, 'opener must leave the stationary pointer')
    await moveTo(more)
    await expect(more).toHaveAttribute('data-held', '')
    if (skin === 'glass') await expect(more).toHaveAttribute('data-dk-glass-contact', '')
    // A window exit, unlike a menu exit, ends the press. Returning with
    // the button still down must not resurrect just the CSS shrink.
    const openerY = opener.y + opener.height / 2
    await page.mouse.move(-16, openerY)
    await expect(more).not.toHaveAttribute('data-held')
    await page.mouse.move(opener.x + opener.width / 2, openerY)
    await expect(more).not.toHaveAttribute('data-held')
    await expect(more).not.toHaveAttribute('data-dk-glass-contact')
    await moveTo(rows.first())
    await expect(rows.first()).not.toHaveAttribute('data-held')
    await page.mouse.up()
    await expect(card('menu').getByLabel('已收藏')).toHaveCount(0)
    if (await popup.isVisible()) await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
  }
}
