import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkAlbumReview } from './check-album-review.mjs'

// A host may use 10px for its rem grid or enlarge all text. Check the copied
// programs without relying on any size overrides from the gallery shell.
export async function checkHostTypography(page, origin) {
  const size = page.viewportSize()
  const open = async (id, fontSize = '10px') => {
    await page.goto(new URL('./review/?case=' + id, origin).href)
    const panel = page.locator('[data-review-case]')
    await expect(panel).toHaveAttribute('data-review-case', id)
    await panel.evaluate((_, size) => { document.documentElement.style.fontSize = size }, fontSize)
    return panel
  }
  try {
    await page.setViewportSize({ width: 320, height: 700 })
    const selection = await open('default-selection')
    const track = selection.locator('.switch__control')
    await expect(track).toHaveCSS('width', '40px')
    await expect(track).toHaveCSS('height', '22px')
    await expect(selection.locator('.checkbox__control').first()).toHaveCSS('width', '18px')

    const controls = await open('controls')
    await expect(controls.locator('.progress-bar__output')).toHaveCSS('font-size', '14px')
    const radio = controls.locator('.radio__control').first()
    await expect(radio).toHaveCSS('width', '16px')
    await expect(radio).toHaveCSS('border-radius', '50%')
    assert.equal(await radio.evaluate(el =>
      getComputedStyle(el.querySelector('.radio__indicator'), '::before').borderTopLeftRadius), '50%')
    await expect((await open('default-slider')).locator('.slider__output')).toHaveCSS('font-size', '14px')
    await expect((await open('default-card')).locator('.card__description')).toHaveCSS('line-height', '20px')

    await expect((await open('list', '32px')).locator('.eu-data-summary')).toHaveCSS('font-size', '24px')
    await expect((await open('settings', '32px')).locator('.eu-settings-status')).toHaveCSS('font-size', '24px')
    const cover = await open('default-cover-sample', '32px')
    const preview = cover.getByRole('button', { name: '预览封面' })
    const gaps = await preview.evaluate(button => {
      const box = button.getBoundingClientRect()
      const icon = button.querySelector('[data-eu-icon-action="expand"]').getBoundingClientRect()
      return [icon.left - box.left, box.right - icon.right, icon.top - box.top, box.bottom - icon.bottom]
    })
    assert(Math.min(...gaps) >= 2, 'Enlarged preview icon touches the button edge: ' + gaps)
    await preview.click()
    await expect(cover.locator('output')).toHaveText('潮汐')
    await checkFeedbackColumn(page, origin)
    await checkIconButtons(page, origin)
    await checkAlbumReview(page, origin)
  } finally {
    await page.setViewportSize(size)
  }
}

async function checkIconButtons(page, origin) {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto(new URL('./review/?case=controls&tools&density=compact', origin).href)
  const buttons = page.locator('[data-album-tools] button')
  await expect(buttons).toHaveCount(4)
  for (const size of [16, 32]) {
    const [add, disabled, glass, wide] = await buttons.evaluateAll((nodes, size) => {
      document.documentElement.style.fontSize = size + 'px'
      return nodes.map(node => {
        const box = node.getBoundingClientRect()
        const svg = node.querySelector('svg').getBoundingClientRect()
        return { width: box.width, height: box.height, gap: Math.min(svg.left - box.left, box.right - svg.right,
          svg.top - box.top, box.bottom - svg.bottom) }
      })
    }, size)
    for (const box of [add, disabled, glass]) {
      assert(box.width === box.height && box.gap >= 3, 'Icon button at ' + size + 'px: ' + JSON.stringify(box))
      if (size === 16) assert.equal(box.width, 32)
    }
    assert.equal(wide.width, 88)
    assert.equal(wide.height, glass.height)
  }
}

async function checkFeedbackColumn(page, origin) {
  await page.goto(new URL('./review/?case=controls&feedback', origin).href)
  const column = page.locator('[data-feedback]')
  const notice = column.getByRole('alert')
  await expect(notice).toBeVisible()
  // A fixed sidebar can be much narrower than the desktop viewport.
  for (const [width, size, dir] of [[320, 10, 'ltr'], [1280, 16, 'ltr'], [1280, 32, 'rtl']]) {
    await page.setViewportSize({ width, height: 900 })
    const layout = await column.evaluate((host, { size, dir }) => {
      host.dir = dir
      document.documentElement.style.fontSize = size + 'px'
      const rect = selector => host.querySelector(selector).getBoundingClientRect()
      const icon = rect('.eu-notice__icon')
      const title = rect('.eu-notice__title')
      const copy = rect('.eu-notice__copy')
      const action = rect('.eu-notice button')
      const start = box => dir === 'rtl' ? box.right : box.left
      const fits = [host, ...host.querySelectorAll('.eu-status-badge, .eu-notice, .eu-empty-state, button')]
        .every(node => node.scrollWidth <= node.clientWidth + 1)
      return { fits, below: action.top > copy.bottom, indent: start(action) - start(copy),
        centers: icon.top + icon.height / 2 - title.top - title.height / 2 }
    }, { size, dir })
    assert(layout.fits && layout.below && Math.abs(layout.indent) <= 1 && Math.abs(layout.centers) <= 2,
      'Narrow feedback at ' + size + 'px: ' + JSON.stringify(layout))
  }
  const retry = column.getByRole('button', { name: '完成归档并返回' })
  await retry.press('Space')
  await expect(column.getByRole('status')).toContainText('归档完成')
  await expect(retry).toBeFocused()
}
