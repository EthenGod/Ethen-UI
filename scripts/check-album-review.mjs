import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Use the browser's color conversion for oklch and alpha compositing, just as
// in the real label. The surrounding surface is opaque in both themes.
function reviewLabels(root) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  function paint(color) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
  }
  function luminance() {
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    const linear = n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4
    return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b)
  }
  return [...root.querySelectorAll('.avatar__fallback, .chip__label')].map(label => {
    const parent = label.parentElement
    const range = document.createRange()
    range.selectNodeContents(label)
    const box = parent.getBoundingClientRect(), text = range.getBoundingClientRect()
    paint(getComputedStyle(root).backgroundColor)
    paint(getComputedStyle(parent).backgroundColor)
    paint(getComputedStyle(label).backgroundColor)
    const bg = luminance()
    paint(getComputedStyle(label).color)
    const fg = luminance()
    return { label: label.textContent, size: parseFloat(getComputedStyle(label).fontSize),
      ratio: (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05),
      fits: box.left >= -1 && box.right <= innerWidth + 1 &&
        text.top >= box.top - 1 && text.bottom <= box.bottom + 1 &&
        text.left >= box.left - 1 && text.right <= box.right + 1 }
  })
}

export async function checkAlbumReview(page, origin) {
  await page.setViewportSize({ width: 480, height: 800 })
  for (const mode of ['light', 'dark']) {
    await page.goto(new URL('./review/?case=controls&sizing&density=compact&mode=' + mode, origin).href)
    const root = page.locator('[data-album-review]')
    await expect(root).toBeVisible()
    const select = root.locator('[data-pair=glass] select')
    await checkWrappedOptions(page, select)
    const measure = () => root.locator('[data-pair]').evaluateAll(rows => rows.map(row => {
      const field = row.querySelector('input:not([type=hidden])').getBoundingClientRect()
      const select = row.querySelector('.select__trigger, .dk-picker-anchor select').getBoundingClientRect()
      return { skin: row.dataset.pair, top: select.top - row.getBoundingClientRect().top,
        dy: field.top - select.top, height: select.height, dh: field.height - select.height }
    }))
    for (const size of [10, 16, 24]) {
      await root.evaluate((_, px) => { document.documentElement.style.fontSize = px + 'px' }, size)
      const labels = await root.evaluate(reviewLabels)
      assert.equal(labels.length, 6)
      if (size === 16) assert.deepEqual(labels.slice(0, 3).map(item => item.size), [12, 14, 17])
      for (const label of labels) assert(label.fits && label.ratio >= 4.5, mode + ' ' + size + 'px ' + JSON.stringify(label))
      const before = await measure()
      await root.getByRole('button', { name: '复核', exact: true }).press('Space')
      await expect(root.locator('input[aria-invalid=true]')).toHaveCount(2)
      const after = await measure()
      assert.equal(after.length, 2)
      after.forEach((row, i) => {
        const diffs = [row.dy, row.dh, row.top - before[i].top, row.height - before[i].height]
        assert(diffs.every(d => Math.abs(d) <= 1), mode + ' ' + size + 'px ' + JSON.stringify({ before: before[i], after: row }))
      })
      await root.getByRole('button', { name: '返回修改' }).press('Space')
      await expect(root.locator('input[aria-invalid=true]')).toHaveCount(0)
    }
  }
}

async function checkWrappedOptions(page, select) {
  if (!await select.evaluate(el => getComputedStyle(el).appearance === 'base-select')) return
  const value = await select.inputValue()
  await select.press('Space')
  await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true)
  await page.keyboard.press('End')
  await expect.poll(() => select.evaluate(el => {
    const menu = getComputedStyle(el, '::picker(select)')
    const anchor = el.getBoundingClientRect()
    const last = el.options[el.options.length - 1]
    const box = last.getBoundingClientRect()
    const wrapped = el.options[el.options.length - 3].getBoundingClientRect()
    const bottom = el.dataset.euPickerSide === 'above'
      ? anchor.top - parseFloat(menu.marginBlockEnd)
      : anchor.bottom + parseFloat(menu.marginBlockStart) + parseFloat(menu.height)
    const top = bottom - parseFloat(menu.height)
    return last === document.activeElement && wrapped.height > box.height + 3 &&
      box.top >= top + parseFloat(menu.paddingBlockStart) - 1 && box.top >= 0 &&
      Math.abs(parseFloat(menu.width) - anchor.width) <= 1 &&
      box.bottom <= bottom - parseFloat(menu.paddingBlockEnd) + 1 && box.bottom <= innerHeight
  })).toBe(true)
  await page.keyboard.press('Escape')
  await expect(select).toBeFocused()
  await expect(select).toHaveValue(value)
}
