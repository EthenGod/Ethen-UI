import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const held = 'data-dk-glass-contact'
const dragging = 'data-dk-glass-dragging'

async function at(locator, x = .5, y = .5) {
  await locator.scrollIntoViewIfNeeded()
  const box = await locator.boundingBox()
  assert(box)
  return { x: box.x + box.width * x, y: box.y + box.height * y }
}

export async function checkInterruptedDrags(browser, base) {
  const p = await browser.newPage({ viewport: { width: 1226, height: 1200 }, reducedMotion: 'no-preference' })
  try {
    await p.addInitScript(() => {
      window.pointerReceipt = []
      window.addEventListener('pointerdown', event => {
        if (event.isTrusted) window.mostRecentPointer = event.pointerId
      }, true)
      window.addEventListener('click', event => {
        if (event.target.closest?.('.eu-spot-dialog'))
          window.pointerReceipt.push({ type: 'click', option: !!event.target.closest('[role=option]'),
            backdrop: event.target.matches('.eu-spot-dialog'), detail: event.detail, trusted: event.isTrusted })
      }, true)
      window.addEventListener('pointermove', event => {
        if (event.clientX < 0 || event.buttons === 0 || event.clientX >= innerWidth)
          window.pointerReceipt.push({ type: 'move', x: event.clientX, buttons: event.buttons, trusted: event.isTrusted })
      }, true)
      window.addEventListener('pointerout', event => {
        if (event.relatedTarget === null)
          window.pointerReceipt.push({ type: 'out', x: event.clientX, buttons: event.buttons, trusted: event.isTrusted })
      }, true)
    })
    await p.goto(base + '?mode=dark#glass')
    const trigger = p.getByRole('button', { name: '全局搜索', exact: true })
    await trigger.click()
    const dialog = p.getByRole('dialog', { name: '全局搜索' })
    await expect(dialog).toHaveAttribute('data-presence', 'open')
    const panel = dialog.locator('.eu-spot-panel'), option = dialog.getByRole('option').first()
    const field = dialog.getByRole('textbox', { name: '全局搜索', exact: true })
    const cdp = await p.context().newCDPSession(p)
    const move = (x, y, buttons) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons })

    async function pull(locator, x = .24) {
      const pt = await at(locator, x, .009)
      await p.mouse.move(pt.x, pt.y)
      await p.mouse.down()
      await p.mouse.move(pt.x + 30, pt.y + 5, { steps: 4 })
      return pt
    }
    for (const boundary of ['viewport', 'missing-up', 'blur', 'cancel']) {
      const pt = await pull(panel, .5)
      await expect(panel).toHaveAttribute(dragging, '')
      assert.notEqual(await panel.evaluate(el => getComputedStyle(el).translate), 'none')
      if (boundary === 'viewport') await move(-18, pt.y, 1)
      if (boundary === 'missing-up') await move(pt.x + 44, pt.y, 0)
      if (boundary === 'blur') await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      if (boundary === 'cancel') await p.evaluate(() => document.activeElement.dispatchEvent(
        new PointerEvent('pointercancel', { pointerId: window.mostRecentPointer, pointerType: 'mouse', bubbles: true })))
      await expect(panel).not.toHaveAttribute(held, '')
      await expect(panel).not.toHaveAttribute(dragging, '')
      await move(pt.x, pt.y, 0)
      await p.mouse.up()
      await expect(dialog).toBeVisible()
      await expect(p.locator('.eu-suite-inspector')).toHaveCount(0)
      await expect.poll(() => panel.evaluate(el => getComputedStyle(el).translate)).toBe('none')
      if (boundary === 'blur') await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    }
    // Move back over the same option with the primary button still held. Chrome
    // still generates a click when it sees the same down/up target.
    const receiptStart = await p.evaluate(() => window.pointerReceipt.length)
    const same = await at(option, .24)
    await p.mouse.move(same.x, same.y)
    await p.mouse.down()
    await move(-18, same.y, 1)
    await expect(panel).not.toHaveAttribute(held, '')
    await expect.poll(() => panel.evaluate(el => getComputedStyle(el).translate)).toBe('none')
    await move(same.x, same.y, 1)
    await p.mouse.up()
    await expect(dialog).toHaveAttribute('data-presence', 'open')
    await expect(p.locator('.eu-suite-inspector')).toHaveCount(0)
    const sameOptionClick = await p.evaluate(index => window.pointerReceipt.slice(index).some(event =>
      event.type === 'click' && event.option && event.detail > 0 && event.trusted), receiptStart)
    assert(sameOptionClick, 'the browser must actually dispatch click on the same option')
    const backdropStart = await p.evaluate(() => window.pointerReceipt.length)
    const blank = { x: 18, y: 96 }
    await p.mouse.move(blank.x, blank.y)
    await p.mouse.down()
    await move(-18, blank.y, 1)
    await move(blank.x, blank.y, 1)
    await p.mouse.up()
    await expect(dialog).toHaveAttribute('data-presence', 'open')
    const sameBackdropClick = await p.evaluate(index => window.pointerReceipt.slice(index).some(event =>
      event.type === 'click' && event.backdrop && event.detail > 0 && event.trusted), backdropStart)
    assert(sameBackdropClick, 'the browser must actually dispatch click on the returned backdrop')
    await p.mouse.click(blank.x, blank.y)
    await expect(trigger).toBeFocused()
    await trigger.click()
    await expect(dialog).toHaveAttribute('data-presence', 'open')

    // Unrelated pointer streams must not clear the original mouse session.
    const second = await at(option, .25)
    await p.mouse.move(second.x, second.y); await p.mouse.down()
    await expect(panel).not.toHaveAttribute(held, '')
    await option.evaluate(el => {
      for (const type of ['pointerdown', 'pointermove', 'pointercancel']) {
        el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 99, pointerType: 'pen',
          isPrimary: true, buttons: type === 'pointerdown' ? 1 : 0 }))
      }
    })
    await expect(panel).not.toHaveAttribute(held, '')
    await p.mouse.up()
    const inspector = p.locator('.eu-suite-inspector')
    await expect(inspector).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(inspector).toHaveCount(0)
    await trigger.click()
    await expect(dialog).toHaveAttribute('data-presence', 'open')

    // Native text selection stays on the textarea.
    await field.fill('abcdefghijklmnop 原生选字')
    const fieldArea = await field.boundingBox()
    assert(fieldArea)
    const lineY = fieldArea.y + 12
    await p.mouse.move(fieldArea.x + 14, lineY)
    await p.mouse.down()
    await p.mouse.move(fieldArea.x + 105, lineY, { steps: 8 })
    const selection = await field.evaluate(el => [el.selectionStart, el.selectionEnd])
    assert(selection[1] > selection[0])
    await p.mouse.up()
    await field.fill('')
    await expect(dialog.getByRole('option')).toHaveCount(11)

    // Track and thumb operate independently of the floating material.
    const view = dialog.locator('.eu-spot-scroll > .eu-scroll-viewport')
    const vertical = dialog.locator('.eu-spot-scroll > .eu-scrollbar[data-orientation="vertical"]')
    const thumb = vertical.locator('.eu-scroll-thumb')
    const point = await at(view, .28)
    await p.mouse.move(point.x, point.y)
    await p.mouse.wheel(0, 128)
    await expect(vertical).toHaveAttribute('data-scroll-travel', '')
    await expect(vertical).toHaveCSS('opacity', '1')
    const grab = await at(thumb)
    await p.mouse.move(grab.x, grab.y)
    await p.mouse.down()
    await expect.poll(() => view.evaluate(el => el.style.scrollSnapType)).toBe('none')
    await p.mouse.move(grab.x, grab.y + 30)
    await expect(panel).not.toHaveAttribute(held, '')
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await expect.poll(() => view.evaluate(el => el.style.scrollSnapType)).toBe('')
    const offset = await view.evaluate(el => el.scrollTop)
    await move(grab.x, grab.y + 64, 0)
    await p.mouse.up()
    assert.equal(await view.evaluate(el => el.scrollTop), offset)
    // The previous synthetic blur remains active for document-level controls
    // until we also simulate returning focus to this viewport.
    await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    await field.press('Escape')
    await expect(trigger).toBeFocused()

    const slider = p.getByRole('slider', { name: '音量', exact: true })
    const sliderPoint = await at(slider)
    await slider.evaluate(el => el.addEventListener('gotpointercapture', event => {
      window.sliderCaptureId = event.pointerId
    }, { once: true }))
    await p.mouse.move(sliderPoint.x, sliderPoint.y)
    await p.mouse.down()
    const shell = slider.locator('..')
    await expect(shell).toHaveClass(/is-scrubbing/)
    // A fresh move processes pending capture. Releasing before Chromium has
    // dispatched gotpointercapture does not produce a lostpointercapture event.
    await move(sliderPoint.x + 1, sliderPoint.y, 1)
    await expect.poll(() => slider.evaluate(() => window.sliderCaptureId === window.mostRecentPointer)).toBe(true)
    await slider.evaluate(el => el.releasePointerCapture(window.mostRecentPointer))
    await move(sliderPoint.x + 15, sliderPoint.y, 1)
    await expect(shell).not.toHaveClass(/is-scrubbing/)
    await move(sliderPoint.x, sliderPoint.y, 0)
    await p.mouse.up()
    const before = Number(await slider.inputValue())
    await slider.press('ArrowLeft')
    assert(Number(await slider.inputValue()) < before)
    const rail = p.getByRole('scrollbar', { name: '页面滚动' })
    await expect(rail).toHaveCSS('opacity', '1')
    const docThumb = rail.locator('.eu-scroll-thumb')
    const docPoint = await at(docThumb)
    await p.mouse.move(docPoint.x, docPoint.y)
    await p.mouse.down()
    const captured = () => rail.evaluate(el => el.hasPointerCapture(window.mostRecentPointer))
    await expect.poll(captured).toBe(true)
    await move(1245, docPoint.y + 20, 1)
    await expect.poll(captured).toBe(false)
    await move(docPoint.x, docPoint.y, 0)
    await p.mouse.up()
    const seen = await p.evaluate(() => window.pointerReceipt)
    assert(seen.some(e => (e.type === 'out' || e.x < 0 || e.x >= 1226) && e.buttons === 1 && e.trusted),
      'Trusted Chromium dispatch produced a viewport exit while the primary button was held')
    assert(seen.some(e => e.type === 'move' && e.buttons === 0 && e.trusted), 'Trusted move without the pressed button')
    await p.goto(base + '?mode=light#default')
    await trigger.click()
    await expect(dialog).toHaveAttribute('data-presence', 'open')
    const defaultPoint = await at(option, .24)
    await p.mouse.move(defaultPoint.x, defaultPoint.y)
    await p.mouse.down()
    await move(-18, defaultPoint.y, 1)
    await move(defaultPoint.x, defaultPoint.y, 1)
    await p.mouse.up()
    await expect(dialog).toHaveAttribute('data-presence', 'open')
    await expect(inspector).toHaveCount(0)
    await field.press('Enter')
    await expect(inspector).toBeVisible()

    return { boundaries: ['viewport', 'missing-up', 'blur', 'cancel'], selection, separateThumb: true,
      defaultReturnDoesNotSelect: true, keyboardSelection: true,
      sameOptionClick, sameBackdropClick, unrelatedPointerIgnored: true, sliderCaptureLost: true, documentRailReleased: true }
  } finally { await p.close() }
}
