import { expect } from '@playwright/test'

// A grid column narrower than both the native input's preferred width and
// the suggestion panel. Keep the field in the column and the panel on screen.
function fitsColumn(column) {
  const bounds = column.getBoundingClientRect()
  return document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 &&
    [...column.children, ...column.querySelectorAll('input:not([type=hidden]), textarea, select')].every(node => {
      const box = node.getBoundingClientRect()
      return !box.width || (box.left >= bounds.left - 1 && box.right <= bounds.right + 1)
    })
}

function aligned(field) {
  const menu = field.querySelector('.eu-suite-search-layer:not([data-closed])')
  if (!menu) return false
  const box = field.getBoundingClientRect(), panel = menu.getBoundingClientRect()
  const width = document.documentElement.clientWidth
  const end = getComputedStyle(field).direction === 'rtl' ? box.left : box.right - panel.width
  const target = Math.max(12, Math.min(width - 12 - panel.width, end))
  return panel.width > box.width && panel.right <= width - 11 && Math.abs(target - panel.left) <= 1
}

function visibleAbove(field) {
  const menu = field.querySelector('.eu-suite-search-layer:not([data-closed])')
  const row = menu?.querySelector('[aria-selected="true"]')
  const opening = document.querySelector('.eu-focus-veil[data-active] mask g rect')
  if (!row || !opening) return false
  const view = menu.querySelector('.eu-scroll-viewport').getBoundingClientRect()
  const item = row.getBoundingClientRect()
  const box = field.getBoundingClientRect(), panel = menu.getBoundingClientRect()
  const gap = box.top - panel.bottom
  const y = opening.y.baseVal.value
  return y <= panel.top && y + opening.height.baseVal.value >= box.bottom &&
    gap >= 5 && gap <= 10 && item.top >= view.top - 1 && item.bottom <= view.bottom + 1 &&
    row.contains(document.elementFromPoint(item.left + item.width / 2, item.top + item.height / 2))
}

// Seek both the tint and any independent slide on the actual transition.
// The menu should travel away from the field on either side of it.
function measureOpening(field) {
  const observer = new MutationObserver(async () => {
    const menu = field.querySelector('.eu-suite-search-layer[data-side]')
    if (!menu) return
    const transitions = menu.getAnimations().filter(animation =>
      ['--eu-gallery-popup-strength', 'translate'].includes(animation.transitionProperty))
    if (!transitions.length) return
    observer.disconnect()
    for (const animation of transitions) animation.pause()
    await Promise.all(transitions.map(animation => animation.ready))
    function gap(progress) {
      for (const animation of transitions) {
        animation.currentTime = animation.effect.getComputedTiming().duration * progress
      }
      const box = field.getBoundingClientRect(), panel = menu.getBoundingClientRect()
      return menu.dataset.side === 'top' ? box.top - panel.bottom : panel.top - box.bottom
    }
    const start = gap(.1), end = gap(.9)
    field.dataset.opensOutward = String(end > start + 1)
    for (const animation of transitions) animation.play()
  })
  observer.observe(field, { subtree: true, childList: true, attributeFilter: ['data-side'] })
}

export async function checkNarrowFields(page, origin) {
  const size = page.viewportSize()
  try {
    for (const skin of ['default', 'glass']) {
      await page.setViewportSize({ width: 320, height: 700 })
      await page.goto(new URL('./review/?case=controls&narrow&' + skin, origin).href)
      const column = page.locator('[data-narrow]')
      const field = column.locator('.eu-suite-search-wrap')
      const input = column.getByRole('combobox', { name: '查找城市' })
      await column.evaluate(() => { document.documentElement.style.fontSize = '10px' })
      await expect(input).toHaveCSS('font-size', '14px')
      await column.evaluate(() => { document.documentElement.style.fontSize = '23px' })
      await expect.poll(() => column.evaluate(fitsColumn)).toBe(true)
      await field.evaluate(measureOpening)
      await input.click()
      await expect(field).toHaveAttribute('data-opens-outward', 'true')
      await expect.poll(() => field.evaluate(aligned)).toBe(true)
      await input.press('ArrowDown')
      // A message above the column moves the field without changing its
      // width or firing a scroll or resize event.
      await column.evaluate(node => {
        const note = document.createElement('div')
        note.dataset.testNote = ''
        note.style.height = innerHeight - node.getBoundingClientRect().top - 94 + 'px'
        node.before(note)
      })
      await expect.poll(() => field.evaluate(visibleAbove)).toBe(true)
      await page.locator('[data-test-note]').evaluate(note => note.remove())
      await page.setViewportSize({ width: 640, height: 700 })
      await column.evaluate(node => { node.style.marginLeft = 'auto' })
      await expect.poll(() => field.evaluate(aligned)).toBe(true)
      await column.evaluate(node => { node.dir = 'rtl' })
      await expect.poll(() => field.evaluate(aligned)).toBe(true)
      await page.getByRole('option', { name: '上海' }).click()
      await expect(input).toHaveValue('上海')
      await expect(input).toBeFocused()
      await expect(input).toHaveAttribute('aria-expanded', 'false')
      // Move just the result. A fixed-size field and output can swap sides.
      await field.locator('[role=listbox]').waitFor({ state: 'detached' })
      await column.evaluate(node => { node.style.marginTop = '250px' })
      await input.press('ArrowDown')
      await expect(field.locator('.eu-suite-search-layer')).toHaveAttribute('data-side', 'bottom')
      await column.locator('output').evaluate(node => { node.style.transform = 'translateY(-128px)' })
      await expect.poll(() => field.evaluate(visibleAbove)).toBe(true)
      // Check initial placement with no previous side to fall back on.
      // Keyboard acceptance alone can hide an almost entirely clipped list.
      await page.setViewportSize({ width: 320, height: 700 })
      await page.reload()
      await column.evaluate(node => {
        document.documentElement.style.fontSize = '23px'
        Object.assign(node.style, { zoom: '1.25', marginLeft: '12px', position: 'relative' })
        node.style.top = (innerHeight - 94 - node.getBoundingClientRect().top) / 1.25 + 'px'
      })
      await input.focus()
      await field.evaluate(measureOpening)
      await input.press('ArrowDown')
      await expect(field).toHaveAttribute('data-opens-outward', 'true')
      await expect.poll(() => field.evaluate(visibleAbove)).toBe(true)
      await page.getByRole('option', { name: '香港' }).click()
      await expect(input).toHaveValue('香港')
      await expect(input).toBeFocused()
      // A translated column does not resize. With no intersection events
      // the veil and menu still need to follow it after a delayed start.
      await page.reload()
      await column.evaluate(() => { window.IntersectionObserver = undefined })
      await input.focus()
      await input.press('ArrowDown')
      const panel = field.locator('.eu-suite-search-layer')
      await expect(panel).toHaveAttribute('data-side', 'bottom')
      await panel.evaluate(node => Promise.all(node.getAnimations().map(effect => effect.finished)))
      await column.evaluate(async node => {
        const travel = innerHeight - node.getBoundingClientRect().top - 94
        // A discrete last step makes a stale mask visible after transitionend.
        node.style.transition = 'transform 180ms steps(3, end) 60ms'
        node.style.transform = 'translateY(' + travel + 'px)'
        await Promise.all(node.getAnimations().map(effect => effect.finished))
      })
      await expect.poll(() => field.evaluate(visibleAbove)).toBe(true)
      await input.press('Escape')
      await expect(input).toBeFocused()
      // Enlarge a live field and its results together, including glass-only
      // styles. Navigation and the edit line must still fit the same column.
      await page.reload()
      await input.press('ArrowDown')
      await column.evaluate(() => { document.documentElement.style.fontSize = '32px' })
      await expect(input).toHaveCSS('font-size', '28px')
      await expect(field.getByRole('option').first()).toHaveCSS('font-size', '28px')
      await expect.poll(() => column.evaluate(fitsColumn)).toBe(true)
      await input.press('Enter')
      await expect(input).toHaveValue('香港')
      await expect(input).toBeFocused()
    }
  } finally {
    await page.setViewportSize(size)
  }
}
