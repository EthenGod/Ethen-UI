import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'

const [baseUrl = 'http://127.0.0.1:4184/', output = 'artifacts/default-control-details', phase = 'after'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const directory = resolve(output, phase)
mkdirSync(directory, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const report = { browser: browser.version(), menus: [], checks: {}, drawers: [] }

async function settled(node) {
  await node.evaluate(async element => {
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(element.getAnimations({ subtree: true }).map(animation => animation.finished))
  })
}

async function menu(width, touch, font, mode) {
  const page = await browser.newPage({ viewport: { width, height: 760 }, hasTouch: touch })
  try {
    const client = await page.context().newCDPSession(page)
    await client.send('Page.setFontSizes', { fontSizes: { standard: font } })
    await page.goto(baseUrl + '?mode=' + mode + '#default')
    const picker = page.getByRole('button', { name: /正文字号/ })
    await picker.evaluate(e => window.scrollBy({ top: e.getBoundingClientRect().top - 235, behavior: 'instant' }))
    await picker.press('Space')
    const panel = page.locator('.eu-select-field__popover')
    await expect(panel).toHaveCSS('opacity', '1')
    const items = panel.getByRole('option')
    const shape = await panel.evaluate(e => {
      const option = e.querySelector('[role="option"]')
      return { height: e.offsetHeight, radius: getComputedStyle(e).borderRadius,
        rowHeight: option.offsetHeight, rowRadius: getComputedStyle(option).borderRadius,
        rowGap: getComputedStyle(option.nextElementSibling).marginBlockStart,
        marks: e.querySelectorAll('[data-slot="list-box-item-indicator"]').length }
    })
    await page.mouse.move(0, 0)
    await settled(panel)
    const bounds = await panel.boundingBox()
    const trigger = await picker.boundingBox()
    await page.screenshot({ path: join(directory, 'menu-' + width + '-' + font + '.png'), clip: {
      x: Math.floor(Math.min(bounds.x, trigger.x)) - 3, y: Math.floor(Math.min(bounds.y, trigger.y)) - 3,
      width: Math.ceil(Math.max(bounds.width, trigger.width)) + 6,
      height: Math.ceil(Math.max(bounds.y + bounds.height, trigger.y + trigger.height) - Math.min(bounds.y, trigger.y)) + 6,
    } })
    if (!touch) {
      const first = items.first()
      await first.evaluate(e => e.addEventListener('transitionrun', event => {
        if (event.target === e && event.propertyName === 'background-color') e.dataset.testTintTransition = 'true'
      }))
      await first.hover()
      await settled(first)
      shape.hoverFades = await first.getAttribute('data-test-tint-transition') === 'true'
      if (phase === 'after') assert(shape.hoverFades, 'Pointer hover should transition the item tint')
    }
    await page.keyboard.press('End')
    await expect(items.last()).toBeFocused()
    await expect(items.nth(1)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Enter')
    await expect(panel).toHaveCount(0)
    await expect(picker).toContainText('20 px')
    await expect(picker).toBeFocused()
    if (!touch) {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await picker.click()
      await items.first().hover()
      await page.mouse.down()
      shape.reducedPressScale = await items.first().evaluate(e => {
        const value = getComputedStyle(e).transform
        return new DOMMatrix(value === 'none' ? undefined : value).a
      })
      await page.mouse.up()
      await expect(picker).toContainText('14 px')
      if (phase === 'after') assert.equal(shape.reducedPressScale, 1, 'Reduced motion must preserve the pressed row size')
    }
    if (touch) {
      await picker.tap()
      await items.first().tap({ position: { x: 12, y: shape.rowHeight - 3 } })
      await expect(picker).toContainText('14 px')
      if (font === 32) {
        const palette = page.locator('[data-component="select"] .select__trigger')
        await palette.tap()
        const option = page.getByRole('option', { name: '松石绿' })
        shape.describedRow = await option.evaluate(e => {
          const row = e.getBoundingClientRect(), label = e.querySelector('.label').getBoundingClientRect()
          const hint = e.querySelector('.description').getBoundingClientRect()
          return { height: row.height, hintHeight: hint.height,
            containsText: hint.top >= label.bottom && label.top >= row.top && hint.bottom <= row.bottom &&
              hint.left >= row.left && hint.right <= row.right }
        })
        assert(shape.describedRow.height > 44 && shape.describedRow.containsText, 'Both lines must fit the enlarged touch row')
        await option.tap()
        await expect(palette).toContainText('松石绿')
      }
    }
    assert.equal(shape.marks, 0)
    if (touch) assert(shape.rowHeight >= 44)
    if (phase === 'after' && !touch && font === 16) {
      assert.equal(shape.rowHeight, 26, 'Compact desktop rows should be 26px at the standard text size')
      assert(shape.height < 94, 'The three single-line options should fit below the previous 94px menu height')
      assert(parseFloat(shape.rowRadius) > 6 && parseFloat(shape.radius) > parseFloat(shape.rowRadius))
    }
    report.menus.push({ width, touch, font, mode, ...shape })
  } finally { await page.close() }
}

async function checkboxes() {
  const page = await browser.newPage({ viewport: { width: 960, height: 680 }, deviceScaleFactor: 3 })
  try {
    await page.goto(baseUrl + '?mode=light#default')
    const card = page.locator('[data-component="selection"]')
    const field = card.locator('.checkbox').first()
    const checkbox = card.getByRole('checkbox', { name: '设计' })
    const control = field.locator('.checkbox__control')
    const label = field.locator('.checkbox__content')
    await label.scrollIntoViewIfNeeded()
    async function screenshot(name) {
      const b = await control.boundingBox()
      await page.screenshot({ path: join(directory, 'checkbox-' + name + '.png'),
        clip: { x: Math.floor(b.x) - 5, y: Math.floor(b.y) - 5, width: Math.ceil(b.width) + 10, height: Math.ceil(b.height) + 10 } })
    }
    async function capture(name) {
      await settled(field)
      const shape = await control.evaluate(e => {
        const s = getComputedStyle(e), fill = getComputedStyle(e, '::before'), r = e.getBoundingClientRect()
        return { width: r.width, height: r.height, radius: s.borderRadius, border: s.borderColor,
          background: s.backgroundColor, separateFill: fill.content !== 'none', outline: s.outline }
      })
      await screenshot(name)
      report.checks[name] = shape
    }
    await page.mouse.move(0, 0)
    await capture('checked')
    await label.hover()
    await capture('checked-hover')
    await page.mouse.down()
    await capture('checked-pressed')
    await page.mouse.up()
    await expect(checkbox).not.toBeChecked()
    await capture('unchecked-hover')
    await page.mouse.move(0, 0)
    await capture('unchecked')
    await checkbox.focus()
    await checkbox.press('Space')
    await expect(checkbox).toBeChecked()
    await expect(control).toHaveCSS('outline-style', 'solid')
    await checkbox.press('Space')
    await checkbox.press('Space')
    await expect(checkbox).toBeChecked()
    if (phase === 'after') {
      for (const [name, shape] of Object.entries(report.checks)) {
        assert.equal(shape.separateFill, false, name + ' must use the control contour')
        assert.equal(shape.width, report.checks.unchecked.width)
        assert.equal(shape.height, report.checks.unchecked.height)
        assert.equal(shape.radius, report.checks.unchecked.radius)
        if (name.startsWith('checked')) assert.equal(shape.border, shape.background, name + ' has a second rim')
      }
      assert.notEqual(report.checks['checked-pressed'].background, report.checks['checked-hover'].background)
    }
    await page.emulateMedia({ forcedColors: 'active' })
    await settled(field)
    await screenshot('forced-colors')
    const colors = await control.evaluate(e => ({
      square: getComputedStyle(e).backgroundColor, mark: getComputedStyle(e.querySelector('svg')).color,
    }))
    report.forcedColors = colors
    if (phase === 'after') assert.notEqual(colors.square, colors.mark, 'System palette hid the checkmark')
    await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' })
    await checkbox.press('Space')
    await expect(checkbox).not.toBeChecked()
    report.reducedSeconds = await control.evaluate(e => getComputedStyle(e).transitionDuration.split(',').map(parseFloat))
    assert(report.reducedSeconds.every(seconds => seconds < .002))
    const disabled = card.getByRole('checkbox', { name: '只读' })
    await expect(disabled).toBeDisabled()
    const box = await card.locator('.checkbox[data-disabled] .checkbox__control').boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(disabled).not.toBeChecked()
  } finally { await page.close() }
}

async function drawer(library) {
  const page = await browser.newPage({ viewport: { width: 960, height: 680 } })
  try {
    await page.goto(baseUrl + '#' + library)
    const trigger = page.getByRole('button', { name: '版面设置', exact: true }).first()
    const dialog = page.locator(library === 'default' ? '.drawer__dialog' : '.eu-glass-overlay .dk-dialog')
    await trigger.click()
    await expect(page.getByRole('dialog', { name: '版面设置' })).toBeVisible()
    await settled(dialog)
    const shape = await dialog.evaluate(e => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect(), host = e.closest('.drawer__backdrop, .eu-glass-overlay').getBoundingClientRect()
      return { leftTop: s.borderTopLeftRadius, leftBottom: s.borderBottomLeftRadius, rightTop: s.borderTopRightRadius,
        rightBottom: s.borderBottomRightRadius, edgeGap: host.right - r.right }
    })
    await page.screenshot({ path: join(directory, 'drawer-' + library + '.png') })
    assert(parseFloat(shape.leftTop) > 0 && parseFloat(shape.leftBottom) > 0)
    if (library === 'default' && phase === 'after') {
      assert.equal(shape.rightTop, '0px')
      assert.equal(shape.rightBottom, '0px')
      assert(Math.abs(shape.edgeGap) <= 1)
    }
    if (library === 'glass') assert(parseFloat(shape.rightTop) > 0 && parseFloat(shape.rightBottom) > 0 && shape.edgeGap > 0)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    report.drawers.push({ library, ...shape })
  } finally { await page.close() }
}

try {
  await menu(960, false, 16, 'light')
  await menu(390, true, 16, 'dark')
  await menu(320, true, 32, 'light')
  await checkboxes()
  await drawer('default')
  await drawer('glass')
  console.log('PASS default control details (' + phase + ')')
} finally {
  writeFileSync(join(directory, 'results.json'), JSON.stringify(report, null, 2))
  await browser.close()
}
