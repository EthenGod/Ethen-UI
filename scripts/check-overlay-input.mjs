import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const cases = [
  ['modal', '打开弹窗', '创建项目', 'Enter'],
  ['popover', '点开浮层', '粉色', 'click'],
  ['sheet', '版面设置', '应用排版', 'Enter'],
  ['glass-sheet', '打开侧边面板', '面板自动同步', 'Space'],
]

function observeExit(control) {
  const layer = control.closest('.modal__backdrop, .drawer__backdrop, .popover, .eu-glass-overlay')
  // React Aria exposes the switch through its visually hidden input.
  const hitArea = control.closest('label') ?? control
  const rect = hitArea.getBoundingClientRect()
  const result = { activations: 0, exit: null }
  for (const event of ['click', 'change']) control.addEventListener(event, () => result.activations++)
  // Read the first exit, even when the next input arrives on a late frame.
  const observer = new MutationObserver(() => {
    if (!layer.hasAttribute('data-exiting')) return
    observer.disconnect()
    queueMicrotask(() => {
      const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      result.exit = {
        stillFocused: control === document.activeElement,
        stillClickable: hitArea.contains(target),
        shielded: layer.contains(target),
        scrollLocked: getComputedStyle(document.documentElement).overflow === 'hidden',
      }
    })
  })
  observer.observe(layer, { attributes: true, attributeFilter: ['data-exiting'] })
  return result
}

export async function checkOverlayInput(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1240, height: 862 }, reducedMotion: 'no-preference' })
  const evidence = {}
  try {
    for (const [example, label, action, repeat] of cases) {
      const glass = example.startsWith('glass-')
      await page.goto(baseUrl + '?mode=light#' + (glass ? 'glass' : 'default'))
      const trigger = page.getByRole('button', { name: label, exact: true })
      await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await trigger.press('Space')
      const control = page.getByRole('dialog').getByRole(glass ? 'switch' : 'button', { name: action, exact: true })
      await expect(control).toBeVisible()
      await expect.poll(() => control.evaluate(el => !el.closest('[data-entering]'))).toBe(true)
      await control.focus()
      await expect(control).toBeFocused()
      await expect.poll(() => control.evaluate(el => {
        const hitArea = el.closest('label') ?? el
        const box = hitArea.getBoundingClientRect()
        return hitArea.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }), { message: example + ' is ready for input' }).toBe(true)
      const sample = await control.evaluateHandle(observeExit)
      const rect = await control.boundingBox()
      const top = await page.evaluate(() => scrollY)
      await page.keyboard.press('Escape')
      if (repeat === 'click') await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
      else await page.keyboard.press(repeat)
      await expect(page.locator('[role="dialog"]'), example + ' closes once').toHaveCount(0)
      await expect(trigger).toBeFocused()
      evidence[example] = await sample.jsonValue()
      await sample.dispose()
      assert.deepEqual(evidence[example], {
        activations: 0, exit: { stillFocused: false, stillClickable: false, shielded: true, scrollLocked: true },
      }, example)
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(top)
      if (example === 'modal') await expect(page.getByText('项目已创建', { exact: true })).toHaveCount(0)
      if (example === 'popover') await expect(page.getByText('当前选择：蓝色', { exact: true })).toBeVisible()
    }
    return evidence
  } finally {
    await page.close()
  }
}
