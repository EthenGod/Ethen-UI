import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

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
  } finally {
    await page.setViewportSize(size)
  }
}
