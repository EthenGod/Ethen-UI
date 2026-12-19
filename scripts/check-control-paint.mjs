import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'
import { comparePixels } from './check-glass-pointer-light.mjs'

// Hide one source without changing layout. Occluded pixels must stay still.
async function contribution(page, source, clips) {
  const capture = async () => {
    const images = []
    for (const clip of clips) images.push(await page.screenshot({ clip, caret: 'hide' }))
    return images
  }
  const painted = await capture()
  const restore = await source.evaluate(el => {
    const old = el.style.visibility
    el.style.visibility = 'hidden'
    return old
  })
  try {
    const bare = await capture()
    return Promise.all(painted.map((image, i) => comparePixels(page, image, bare[i])))
  } finally { await source.evaluate((el, old) => { el.style.visibility = old }, restore) }
}

async function sheetPixels(page) {
  await page.getByRole('button', { name: '打开侧边面板', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '外观与偏好' })
  const input = sheet.getByRole('slider', { name: '强度' })
  const track = sheet.locator('.dk-slider-rail')
  const thumb = sheet.locator('.dk-slider-thumb')
  const plane = thumb.locator('.eu-slider-optical-plane')
  // The entering flag clears when the sheet starts sliding. Sample the rail
  // only once the panel has landed and its pointer target is actionable.
  await expect(page.locator('.dk-dialog[data-variant="sheet"]')).toHaveCSS('transform', 'none')
  await sheet.locator('.eu-slider-hit').click({ trial: true })
  await expect(plane).toBeVisible()
  const rail = await track.boundingBox()
  await page.mouse.click(rail.x + rail.width * .6, rail.y + rail.height / 2)
  await page.mouse.move(20, 500)
  await expect(input).toHaveValue('60')
  await expect.poll(async () => {
    const b = await thumb.boundingBox()
    return Math.abs(b.x + b.width / 2 - rail.x - rail.width * .6)
  }).toBeLessThan(.25)
  await expect(thumb).toHaveCSS('width', '42px')
  const lens = await thumb.boundingBox()
  const x = Math.round(lens.x), y = Math.round(lens.y)
  // The flat blue edge leaked into both corners of the 42 × 28 lens.
  // Also require optical paint inside, so disabling the filter cannot pass.
  const [upper, lower, center] = await contribution(page, plane, [
    { x, y: y + 1, width: 2, height: 5 },
    { x, y: y + 22, width: 2, height: 5 },
    { x: x + 6, y: y + 8, width: 14, height: 12 },
  ])
  const result = { upper, lower, center }
  assert(upper < 4 && lower < 4 && center > 3, JSON.stringify(result))
  await page.keyboard.press('Escape')
  await expect(sheet).not.toBeVisible()
  return result
}

async function menuPixels(page) {
  const search = page.getByRole('combobox', { name: '搜索组件' })
  await search.click()
  await search.press('ArrowDown')
  const list = page.locator('.eu-suite-suggestions')
  await expect(list).toHaveCSS('opacity', '1')
  const mark = page.locator('.checkbox[data-selected] .checkbox__indicator').first()
  const box = await mark.boundingBox()
  const menu = await list.boundingBox()
  assert(box.x > menu.x && box.x + box.width < menu.x + menu.width &&
    box.y > menu.y && box.y + box.height < menu.y + menu.height)
  const [leak] = await contribution(page, mark, [box])
  assert(leak < 1, 'The checkbox painted through the suggestions: ' + leak)
  await page.keyboard.press('Escape')
  await expect(list).not.toBeVisible()
  await expect(mark).toBeVisible()
  const accordion = page.locator('.eu-show-accordion-demo')
  await expect(accordion).toHaveCSS('border-top-width', '1px')
  const trigger = accordion.getByRole('button', { name: '交互与动效' })
  await trigger.press('Enter')
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(trigger).toHaveCSS('user-select', 'none')
  assert(await accordion.locator('.accordion__item').evaluateAll(items =>
    items.length === 3 && items.every(el => getComputedStyle(el, '::after').content === 'none')))
  return leak
}

async function dragText(page, selector, copyable) {
  const text = page.locator(selector).first()
  await text.hover({ trial: true })
  const { x, y, width } = await text.evaluate(el => {
    getSelection().removeAllRanges()
    const line = document.createRange()
    line.selectNodeContents(el.querySelector('.eu-reflow-text') ?? el)
    const box = line.getClientRects()[0]
    // Keep the pointer and the browser's caret hit test on the same pixel.
    return { x: Math.round(box.left + 2), y: Math.round(box.top + box.height / 2), width: Math.min(90, box.width - 4) }
  })
  await page.mouse.move(x, y)
  assert(await text.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x, y }),
    'The first line must receive the drag at ' + selector)
  await page.mouse.down()
  try {
    await page.mouse.move(Math.round(x + width), y, { steps: 5 })
    if (copyable) assert(!await text.evaluate(el => !!el.closest('[data-dk-glass-contact], [data-dk-glass-dragging]')),
      'Selecting text must not drag the glass surface at ' + selector)
  } finally { await page.mouse.up() }
  const selection = await text.evaluate(el => {
    // After editing a search field Firefox can stringify a selection as
    // empty even when its DOM range is visible and Ctrl+C copies it.
    const selected = getSelection()
    const range = selected.rangeCount ? selected.getRangeAt(0) : null
    return { inside: el.contains(selected.anchorNode), length: range?.toString().length ?? 0,
      width: range?.getBoundingClientRect().width ?? 0, selectable: getComputedStyle(el).userSelect }
  })
  assert(copyable ? selection.inside && selection.length > 1 && selection.width > 0 : !selection.length,
    page.url() + ' ' + selector + ' ' + JSON.stringify(selection))
}

export async function checkTextSelection(page) {
  for (const [selector, copyable] of [
    ['.eu-suite-card-head h2', false],
    ['.eu-suite-card-foot code', false],
    ['.eu-reading-text p .eu-reflow-text', true],
    ['.eu-data-table tbody .eu-cell-content', true],
    ['.eu-crumbs li:last-child', false],
  ]) {
    await page.locator(selector).first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await settledFrame(page)
    await dragText(page, selector, copyable)
  }
  await page.evaluate(() => getSelection().removeAllRanges())
  const search = page.getByRole('combobox', { name: '搜索组件' })
  await search.fill('Button')
  await search.press('ControlOrMeta+a')
  assert.equal(await search.evaluate(el => el.selectionEnd - el.selectionStart), 6)
  await search.fill('')
  await search.press('Escape')
  const open = page.getByRole('button', { name: '接入项目', exact: true })
  await expect(open).toHaveCSS('user-select', 'none')
  await open.click()
  await expect(page.locator('.eu-suite-guide-heading')).toBeVisible()
  // An actionable paragraph can still be inside the dialog's entrance scale.
  // Its left edge moves farther than our 2px inset. Measure on a settled frame.
  await settledFrame(page)
  if (await page.locator('.eu-suite-root').getAttribute('data-library') === 'glass') {
    await expect(page.locator('.dk-dialog[data-variant="dialog"]')).toHaveCSS('transform', 'none')
  }
  for (const selector of ['.eu-suite-guide-heading p', '.eu-suite-install-command code', '.eu-suite-install > p']) {
    await dragText(page, selector, true)
  }
  await page.keyboard.press('Escape')
}

export async function checkControlPaint(browser, base) {
  const result = {}
  for (const library of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 1234, height: 1208 }, deviceScaleFactor: 1 })
    try {
      await page.goto(base + '?mode=dark#' + library)
      result[library] = library === 'glass' ? await sheetPixels(page) : await menuPixels(page)
      await checkTextSelection(page)
    } finally { await page.close() }
  }
  return result
}
