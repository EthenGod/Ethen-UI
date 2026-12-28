import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Use the browser's default font preference so rem units *and* em media
// queries change together. Applying a font size to <html> misses the latter.
export async function checkNarrowControls(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 320, height: 700 }, hasTouch: true })
  const client = await page.context().newCDPSession(page)
  const evidence = []
  try {
    for (const size of [16, 32]) {
      await client.send('Page.setFontSizes', { fontSizes: { standard: size, fixed: size } })
      for (const library of ['default', 'glass']) {
        await page.goto(baseUrl + '?mode=light#' + library)
        const search = page.getByLabel('搜索组件', { exact: true })
        await search.fill('输入')
        const clear = page.getByRole('button', { name: '清空组件搜索' })
        await search.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
        // A four-pixel footer overflow used to toggle the native gutter on
        // alternate frames. The clear action then moved between down and up.
        await page.evaluate(() => document.fonts.ready)
        const positions = await clear.evaluate(async node => {
          const frames = []
          for (let i = 0; i < 6; i++) {
            await new Promise(requestAnimationFrame)
            const { x, y } = node.getBoundingClientRect()
            const root = document.documentElement
            frames.push([x, y, root.scrollWidth - root.clientWidth, root.hasAttribute('data-eu-document-rail')])
          }
          return frames
        })
        assert(positions.every(([x, y, overflow, rail]) =>
          x === positions[0][0] && y === positions[0][1] && overflow <= 1 && rail),
          library + ' at ' + size + 'px must keep one stable touch target: ' + JSON.stringify(positions))
        const target = await clear.evaluate(node => {
          const { left, top, width, height } = node.getBoundingClientRect()
          const x = left + width / 2, y = top + height / 2
          return { x, y, width, height, hit: node.contains(document.elementFromPoint(x, y)) }
        })
        assert(target.hit && target.width >= 44 && target.height >= 44, JSON.stringify(target))
        await page.touchscreen.tap(target.x, target.y)
        await expect(search).toHaveValue('')
        await expect(clear).toHaveCount(0)
        await expect(search).toBeFocused()
        await expect(page.locator('[data-component]')).toHaveCount(gallerySize(library))
        if (library === 'default') {
          const contained = await page.locator('[data-component="buttons"] .eu-show-buttons-demo > div:first-child > button, [data-component="tabs"] [role="tab"]').evaluateAll(nodes =>
            nodes.map(node => {
              const stage = node.closest('.eu-suite-stage').getBoundingClientRect()
              const box = node.getBoundingClientRect()
              return box.left >= stage.left - 1 && box.right <= stage.right + 1 && node.scrollWidth <= node.clientWidth + 1
            }))
          assert.equal(contained.length, 5)
          assert(contained.every(Boolean), 'Button and tab labels must fit their cards')
          const strip = page.locator('[data-component="tabs"] .tabs__list-container__scroller')
          const overflow = await strip.evaluate(node => node.scrollWidth - node.clientWidth)
          assert(overflow <= 1, 'Equal-width tabs must fit without a scroll arrow over a label')
          if (size === 16) {
            const divider = page.getByRole('separator', { name: '调整演示分栏宽度' })
            await divider.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
            const box = await divider.boundingBox()
            const x = box.x + box.width / 2, y = box.y + box.height / 2
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
            for (const dx of [6, 14, 22, 32]) {
              await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] })
            }
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
            assert((await divider.boundingBox()).x > box.x + 12, 'The narrow touch handle must resize its panels')
            await expect(divider.locator('.eu-resizable-grip')).toHaveCSS('opacity', '0')
          }
        }
        if (size === 32) {
          await page.setViewportSize({ width: 320, height: 340 })
          const opener = page.getByRole('button', { name: '版面设置', exact: true })
          await opener.tap()
          const sheet = page.getByRole('dialog', { name: '版面设置' })
          const field = sheet.locator('.eu-select-field, .dk-field').first()
          const fits = await field.evaluate(node => {
            const body = node.closest('.drawer__body, .dk-dialog-body').getBoundingClientRect()
            const row = node.getBoundingClientRect()
            return row.top >= body.top - 1 && row.bottom <= body.bottom + 1
          })
          assert(fits, 'Enlarged text must leave a full field visible in the short drawer')
          await sheet.getByRole('button', { name: '应用排版' }).tap()
          await expect(sheet).toHaveCount(0)
          await expect(opener).toBeFocused()
          await page.setViewportSize({ width: 320, height: 700 })
        }
        await page.goto(baseUrl + '?sample&mode=light#' + library)
        const states = page.getByRole('radiogroup', { name: '预览按钮状态' })
        await states.getByRole('radio', { name: '等待' }).tap()
        await expect(states.getByRole('radio', { name: '等待' })).toBeChecked()
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        assert(overflow <= 1, 'The sample header and state controls must fit at ' + size + 'px')
        evidence.push({ library, size, clearWidth: target.width, clearHeight: target.height, overflow })
      }
    }
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto(baseUrl + '?sample#default')
    const states = page.getByRole('radiogroup', { name: '预览按钮状态' })
    await states.getByRole('radio', { name: '正常' }).focus()
    await page.keyboard.press('ArrowRight')
    const focus = states.getByRole('radio', { name: '禁用' })
    await expect(focus).toBeFocused()
    await expect(focus).not.toBeChecked()
    const outline = await focus.evaluate(node => getComputedStyle(node).outlineStyle)
    assert.notEqual(outline, 'none', 'The keyboard destination needs a visible system-colour outline')
    await expect(states.getByRole('radio', { name: '正常' })).toBeChecked()
    await page.keyboard.press('Enter')
    await expect(focus).toBeChecked()
    await page.keyboard.press('ArrowLeft')
    await expect(focus).toBeChecked()
    await page.keyboard.press('Space')
    await expect(states.getByRole('radio', { name: '正常' })).toBeChecked()
    return evidence
  } finally {
    await page.close()
  }
}
