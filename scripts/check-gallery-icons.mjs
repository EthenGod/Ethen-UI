import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

function offset(link) {
  return link.locator('[data-eu-icon-direction]').evaluate(icon => parseFloat(getComputedStyle(icon).translate) || 0)
}

async function keyboardFocus(link) {
  await link.focus()
  await link.press('Shift+Tab')
  await link.page().keyboard.press('Tab')
  await expect(link).toBeFocused()
}

export async function checkGalleryIcons({ browser, baseUrl, check }) {
  for (const library of ['default', 'glass']) {
    await check(library + '-gallery-and-album-icon-actions', async () => {
      const page = await browser.newPage({ viewport: { width: 1226, height: 900 }, reducedMotion: 'no-preference' })
      try {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })
        })
        await page.goto(baseUrl + '#' + library)
        const guide = page.getByRole('button', { name: '接入项目', exact: true })
        await expect(guide).toHaveAttribute('aria-haspopup', 'dialog')
        await guide.click()
        const dialog = page.getByRole('dialog')
        const download = dialog.getByRole('link', { name: /下载组件库/ })
        await expect(download.locator('svg')).toHaveCount(1)
        await expect(download.locator('.eu-icon-download')).toHaveAttribute('aria-hidden', 'true')
        await dialog.getByRole('button', { name: '复制代码' }).click()
        await expect(dialog.getByRole('status').filter({ hasText: '代码已复制' })).toHaveCount(1)
        await expect(dialog.getByRole('button', { name: '已复制' }).locator('.eu-icon-check')).toHaveAttribute('aria-hidden', 'true')
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)

        const forward = page.getByRole('link', { name: '交互样板', exact: true })
        await forward.hover({ position: { x: 3, y: 5 } })
        await expect.poll(() => offset(forward)).toBe(2)
        await page.mouse.move(0, 0)
        await expect.poll(() => offset(forward)).toBe(0)
        await keyboardFocus(forward)
        await expect.poll(() => offset(forward)).toBe(2)
        await forward.press('Enter')
        const back = page.getByRole('link', { name: '组件目录', exact: true })
        await back.hover()
        await expect.poll(() => offset(back)).toBe(-2)

        const preview = page.getByRole('button', { name: '预览封面', exact: true })
        await expect(preview).toHaveAttribute('aria-haspopup', 'dialog')
        await expect(preview.locator('.eu-icon-maximize-2')).toHaveAttribute('aria-hidden', 'true')
        await preview.click()
        await expect(dialog).toHaveAccessibleName('封面预览')
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await page.getByRole('button', { name: '查看实现' }).click()
        await expect(dialog.locator('a[target="_blank"] .eu-icon-arrow-up-right[aria-hidden="true"]')).toHaveCount(2)
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await back.click()
        await expect(forward).toBeVisible()
      } finally { await page.close() }
    })
  }

  await check('navigation-icons-respect-touch-and-both-motion-preferences', async () => {
    for (const library of ['default', 'glass']) {
      const touch = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } })
      try {
        await touch.goto(baseUrl + '#' + library)
        const forward = touch.getByRole('link', { name: '交互样板', exact: true })
        await expect(forward).toBeVisible()
        const themeIcon = touch.locator('[data-eu-theme-toggle] svg')
        await expect(themeIcon).toHaveCSS('width', '18px')
        await expect(themeIcon).toHaveCSS('height', '18px')
        // Observe the real tap's resulting hover state before default navigation replaces the document.
        await forward.evaluate(link => link.addEventListener('click', event => event.preventDefault(), { once: true }))
        await forward.tap()
        assert.equal(await offset(forward), 0)
        await expect(forward.locator('svg')).not.toHaveCSS('translate', '2px')
        await touch.goto(baseUrl + '?sample#' + library)
        const icon = touch.getByRole('button', { name: '预览封面', exact: true }).locator('.eu-icon-maximize-2')
        await expect(icon).toHaveCSS('width', '16px')
        await expect(icon).toHaveCSS('height', '16px')
      } finally { await touch.close() }

      for (const system of [true, false]) {
        const page = await browser.newPage({ reducedMotion: system ? 'reduce' : 'no-preference' })
        try {
          await page.goto(baseUrl + (system ? '' : '?motion=reduced') + '#' + library)
          const forward = page.getByRole('link', { name: '交互样板', exact: true })
          await forward.hover()
          await expect(forward.locator('svg')).toHaveCSS('translate', 'none')
          await keyboardFocus(forward)
          await expect(forward.locator('svg')).toHaveCSS('translate', 'none')
          await forward.press('Enter')
          const back = page.getByRole('link', { name: '组件目录', exact: true })
          await back.hover()
          await expect(back.locator('svg')).toHaveCSS('translate', 'none')
        } finally { await page.close() }
      }
    }
  })
}
