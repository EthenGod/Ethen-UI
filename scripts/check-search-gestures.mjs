import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Read painted geometry, including ancestor transforms, for all three parts.
function searchGeometry(group) {
  return group.evaluate(root => {
    const bounds = element => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2, width, height }
    }
    return {
      input: bounds(root.querySelector('input')),
      icon: bounds(root.querySelector('svg')),
      clear: bounds(root.querySelector('button')),
    }
  })
}

export async function checkSearchGestures(browser, base, { touch, reduced }) {
  const context = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1226, height: 1200 },
    isMobile: touch, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  try {
    const page = await context.newPage(), url = new URL(base)
    url.hash = 'glass'
    await page.goto(url.href)
    const field = page.getByLabel('搜索组件', { exact: true })
    const group = page.locator('.eu-suite-glass-search')
    const clear = group.getByRole('button', { name: '清空组件搜索' })
    await field.fill('输入')
    await group.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const session = touch ? await context.newCDPSession(page) : null
    const contact = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ x: point.x, y: point.y }] : [] })
    async function down(point) {
      if (touch) await contact('touchStart', point)
      else { await page.mouse.move(point.x, point.y); await page.mouse.down() }
    }
    const move = point => touch ? contact('touchMove', point) : page.mouse.move(point.x, point.y, { steps: 3 })
    const up = () => touch ? contact('touchEnd') : page.mouse.up()
    const geometry = () => searchGeometry(group)
    const rest = await geometry()
    await down(rest.icon)
    if (!reduced) await expect.poll(async () => (await geometry()).input.width / rest.input.width).toBeGreaterThan(1.006)
    await move({ x: rest.icon.x - 64, y: rest.icon.y })
    if (!reduced) await expect.poll(async () => (await geometry()).input.x - rest.input.x).toBeLessThan(-1)
    const pulled = await geometry()
    const sx = pulled.input.width / rest.input.width, sy = pulled.input.height / rest.input.height
    if (reduced) assert.deepEqual(pulled, rest)
    for (const part of ['icon', 'clear']) {
      const x = (pulled[part].x - pulled.input.x) / sx, y = (pulled[part].y - pulled.input.y) / sy
      assert(Math.abs(x - (rest[part].x - rest.input.x)) < .15, part + ' slipped horizontally')
      assert(Math.abs(y - (rest[part].y - rest.input.y)) < .15, part + ' slipped vertically')
    }
    await up()
    await expect.poll(geometry).toEqual(rest)

    await down(rest.clear)
    if (!reduced) await expect.poll(async () => (await geometry()).clear.width / rest.clear.width).toBeGreaterThan(1.005)
    const pressed = await geometry()
    assert(Math.abs(pressed.clear.y - rest.clear.y) < .15, 'The clear button jumped on press')
    assert.deepEqual(pressed.input, rest.input, 'The clear action pulled the surrounding input')
    await move({ x: rest.clear.x - 60, y: rest.clear.y })
    await move(rest.clear)
    await up()
    await expect(field).toHaveValue('输入')
    if (touch) await clear.tap()
    else await clear.click()
    await expect(field).toHaveValue('')
    await expect(field).toBeFocused()
    await field.fill('保存')
    await field.press('Home')
    await field.press('Shift+End')
    assert.deepEqual(await field.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, 2])
    await field.press('Tab')
    await expect(clear).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(field).toBeFocused()
    await expect(field).toHaveValue('')
    url.hash = 'default'
    await page.goto(url.href)
    const searchIcon = page.locator('.eu-suite-search [data-slot="search-field-search-icon"]')
    await searchIcon.scrollIntoViewIfNeeded()
    const icon = await searchIcon.boundingBox()
    const x = icon.x + icon.width / 2, y = icon.y + icon.height / 2
    if (touch) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await expect(field).toBeFocused()
    await field.fill('输入')
    await field.press('Escape')
    await expect(field).toHaveValue('输入')
    await expect(field).toHaveAttribute('aria-expanded', 'false')
    await expect(field).toBeFocused()
    return { touch, reduced, shiftX: pulled.input.x - rest.input.x, clearShiftY: pressed.clear.y - rest.clear.y }
  } finally { await context.close() }
}
