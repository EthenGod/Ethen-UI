import { expect } from '@playwright/test'

// Use the current focus for every key after opening. Locator.press would
// refocus the trigger, hiding a lost focus or a key sent to the exiting row.
function reachable(option) {
  const view = option.closest('.eu-scroll-viewport, .select__popover, .combo-box__popover').getBoundingClientRect()
  const row = option.getBoundingClientRect()
  return row.top >= view.top - 1 && row.bottom <= view.bottom + 1 &&
    option.contains(document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2))
}

// Sample the exit at the point where a click would submit the form. A real
// second input can arrive after the entire transition on a busy machine.
function watchDismissal(list) {
  const surface = list.closest('.select__popover, .combo-box__popover')
  const button = document.querySelector('button[type="submit"]')
  const rect = button.getBoundingClientRect()
  const hit = () => document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
  const result = { covered: list.contains(hit()), exit: null }
  const observer = new MutationObserver(() => {
    if (!surface.hasAttribute('data-exiting')) return
    observer.disconnect()
    queueMicrotask(() => {
      if (surface.isConnected) result.exit = hit() === surface
    })
  })
  observer.observe(surface, { attributes: true, attributeFilter: ['data-exiting'] })
  return result
}

async function dismissOverSubmit(page, list, trigger) {
  // A positioned row is hit-testable even at zero opacity. Escape before
  // the first visible frame can legitimately unmount it without an exit.
  const popup = page.locator('.select__popover, .combo-box__popover').filter({ has: list })
  await expect(popup).toHaveCSS('opacity', '1')
  const dismissal = await list.evaluateHandle(watchDismissal)
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  const { covered, exit } = await dismissal.jsonValue()
  await dismissal.dispose()
  expect(covered).toBe(true)
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !!document.querySelector('.eu-theme[data-reduce-motion="true"]'))
  if (!reduced) expect(exit).toBe(true)
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden')
  await expect(trigger).toBeFocused()
}

async function checkComboReturn(page, origin) {
  await page.goto(new URL('./review/?case=controls&album-select&editable', origin).href)
  const input = page.getByRole('combobox', { name: '归档到' })
  const list = page.getByRole('listbox')
  async function active(name) {
    const row = list.getByRole('option', { name, exact: true })
    await expect(input).toBeFocused()
    await expect(input).toHaveAttribute('aria-activedescendant', await row.getAttribute('id'))
    await expect.poll(() => row.evaluate(reachable)).toBe(true)
  }
  await input.focus()
  await page.keyboard.press('ArrowDown')
  await active('影集 1')
  await page.keyboard.press('ArrowDown')
  await active('影集 3')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('output')).toBeEmpty()
  await active('影集 1')
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden')
  await dismissOverSubmit(page, list, input)
  await page.keyboard.press('ArrowDown')
  await active('影集 1')
  await page.keyboard.press('Enter')
  await expect(list).toHaveCount(0)
  await expect(page.locator('output')).toHaveText('0')
  await expect(input).toHaveValue('影集 1')
  await expect(input).toBeFocused()
}

export async function checkSelectReturn(page, origin) {
  const previous = page.viewportSize()
  try {
    await page.setViewportSize({ width: 390, height: 480 })
    for (const variant of ['field', 'compound']) {
      await page.goto(new URL('./review/?case=controls&album-select&' + variant, origin).href)
      const trigger = page.getByRole('button', { name: /归档到/ })
      const list = page.getByRole('listbox')
      const first = list.getByRole('option', { name: '影集 1', exact: true })
      const last = list.getByRole('option', { name: '影集 24', exact: true })
      const press = key => page.keyboard.press(key)
      await trigger.press('Space')
      await expect(first).toBeFocused()
      await press('End')
      await expect(last).toBeFocused()
      await expect.poll(() => last.evaluate(reachable)).toBe(true)
      await press('Escape')
      await press('Space')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      await expect(page.locator('output')).toHaveText('0')
      await expect(first).toBeFocused()
      await expect(first).toHaveAttribute('aria-selected', 'true')
      await expect.poll(() => first.evaluate(reachable)).toBe(true)
      await press('ArrowDown')
      await expect(list.getByRole('option', { name: '影集 3', exact: true })).toBeFocused()
      await press('End')
      await press('Enter')
      await expect(page.locator('output')).toHaveText('23')
      await expect(list).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await press('Space')
      await expect(last).toBeFocused()
      await expect(last).toHaveAttribute('aria-selected', 'true')
      await expect.poll(() => last.evaluate(reachable)).toBe(true)
      await dismissOverSubmit(page, list, trigger)
    }
    await checkComboReturn(page, origin)
  } finally {
    await page.setViewportSize(previous)
  }
}
