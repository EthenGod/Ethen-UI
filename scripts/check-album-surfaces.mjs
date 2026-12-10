import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkAlbumSurfaces({ page, baseUrl, check, screenshot }) {
  const pageRoot = page.locator('.eu-proof-root')
  const material = '.eu-suite-material-layer'

  async function open(library, mode, viewport, reducedMotion = 'no-preference') {
    await page.goto('about:blank')
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion })
    await page.goto(new URL('?sample&mode=' + mode + '#' + library, baseUrl).href)
    await expect(pageRoot).toHaveAttribute('data-library', library)
    await page.locator('.eu-proof-mat img').evaluate(img => img.decode())
  }

  async function drag(host, grip, children, during) {
    const anchor = await grip.boundingBox()
    assert(anchor)
    const x = anchor.x + anchor.width * .5
    const y = anchor.y + anchor.height * .45
    const pose = () => host.evaluate((element, selectors) =>
      Object.fromEntries([':scope', ...selectors].map(selector => {
        const node = selector === ':scope' ? element : element.querySelector(selector)
        const rect = node.getBoundingClientRect()
        return [selector, { x: rect.left + rect.width / 2, width: rect.width }]
      })), children)
    const before = await pose()
    await page.mouse.move(x, y)
    await page.mouse.down()
    try {
      await expect(host).toHaveAttribute('data-dk-glass-contact', '')
      await page.mouse.move(x + 90, y + 14, { steps: 8 })
      await expect(host).toHaveAttribute('data-dk-glass-dragging', '')
      const held = await pose()
      const offsets = Object.fromEntries(Object.keys(held).map(selector => {
        // Remove the parent scale's effect on each descendant's center.
        const scale = held[':scope'].width / before[':scope'].width
        const scaleShift = (before[selector].x - before[':scope'].x) * (scale - 1)
        return [selector, held[selector].x - before[selector].x - scaleShift]
      }))
      assert(offsets[':scope'] > 1, 'The actual grouped surface should follow the pointer')
      for (const selector of children)
        assert(Math.abs(offsets[':scope'] - offsets[selector]) < .8, selector + ' should follow the surface in the same held frame')
      if (during) await during()
      return offsets
    } finally {
      await page.mouse.up()
      await expect(host).not.toHaveAttribute('data-dk-glass-motion', '')
      const released = await pose()
      for (const selector of Object.keys(before)) assert(Math.abs(released[selector].x - before[selector].x) < .5)
    }
  }

  await check('sample-glass-frames-carry-album-controls-and-artwork', async () => {
    await open('glass', 'dark', { width: 1226, height: 1200 })
    const settings = page.locator('.eu-proof-settings')
    const mat = page.locator('.eu-proof-mat')
    const header = page.locator('.eu-proof-header-surface')
    const selected = header.getByRole('radio', { name: '液态玻璃' })
    const preview = page.getByRole('button', { name: '预览封面' })
    const dialog = page.getByRole('dialog', { name: '封面预览' })
    const settingsMotion = await drag(settings, settings.getByRole('heading'), [material, 'h2', 'input', 'button[type=submit]'])
    const imageMotion = await drag(mat, mat.locator('img'), [material, 'img', '.eu-proof-titles'])
    const headerMotion = await drag(header, selected, [material, '.eu-suite-brand', '.eu-proof-catalog', '.dk-segments [aria-checked=true]', '.dk-selection-pane'], async () => {
      await expect(selected).not.toHaveAttribute('data-dk-glass-motion', '')
    })
    // A direct grab of the submit button has its own feedback without submitting.
    // Pull toward the inside so the real pointer gesture fits the 1226px viewport.
    const rect = await preview.boundingBox()
    assert(rect)
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await page.mouse.down()
    try {
      await page.mouse.move(rect.x + rect.width / 2 - 90, rect.y + rect.height / 2 + 14, { steps: 8 })
      await expect(settings).not.toHaveAttribute('data-dk-glass-dragging', '')
      await expect(preview).toHaveAttribute('data-dk-glass-dragging', '')
    } finally {
      await page.mouse.up()
    }
    await expect(dialog).toHaveCount(0)
    await expect(settings).not.toHaveAttribute('data-dk-glass-motion', '')

    const title = page.getByRole('textbox', { name: '封面标题' })
    const text = await title.boundingBox()
    assert(text)
    await page.mouse.move(text.x + 13, text.y + text.height / 2)
    await page.mouse.down()
    try {
      await page.mouse.move(text.x + 82, text.y + text.height / 2, { steps: 8 })
    } finally {
      await page.mouse.up()
    }
    const selection = await title.evaluate(node => node.selectionEnd - node.selectionStart)
    assert(selection > 0, 'Native mouse selection should survive a grouped settings surface')
    await title.fill('靠岸影集')
    const format = page.getByRole('combobox', { name: '封面画幅' })
    await format.click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await expect(format).toHaveValue('1:1')

    await preview.focus()
    await page.keyboard.press('Enter')
    await expect(dialog).toContainText('靠岸影集')
    await page.keyboard.press('Escape')
    await expect(preview).toBeFocused()
    return { settingsMotion, imageMotion, headerMotion, selectedCharacters: selection }
  })

  for (const library of ['default', 'glass']) {
    await check('sample-' + library + '-narrow-rounded-print-and-reduced-motion', async () => {
      await open(library, 'light', { width: 320, height: 760 }, 'reduce')
      const title = page.getByRole('textbox', { name: '封面标题' })
      await title.fill('沿岸影集')
      const print = page.locator('.eu-proof-mat .eu-proof-print')
      await print.scrollIntoViewIfNeeded()
      const frame = (await page.screenshot({ scale: 'css' })).toString('base64')
      const clipping = await print.evaluate(async (element, png) => {
        const screenshot = new Image()
        screenshot.src = 'data:image/png;base64,' + png
        await screenshot.decode()
        const canvas = document.createElement('canvas')
        canvas.width = screenshot.width
        canvas.height = screenshot.height
        const pixels = canvas.getContext('2d')
        pixels.drawImage(screenshot, 0, 0)
        const box = element.getBoundingClientRect()
        const x = Math.round(box.left)
        const y = Math.round(box.top) + 1
        const color = at => Array.from(pixels.getImageData(at, y, 1, 1).data).slice(0, 3)
        const outside = color(x - 1)
        const corner = color(x + 1)
        const edge = color(x + 18)
        const distance = (first, second) => Math.hypot(...first.map((channel, index) => channel - second[index]))
        return {
          radius: parseFloat(getComputedStyle(element).borderRadius), outside, corner, edge,
          cornerDifference: distance(corner, outside),
          edgeDifference: distance(edge, outside),
          viewportWidth: document.documentElement.clientWidth,
          contentWidth: document.documentElement.scrollWidth,
        }
      }, frame)
      // Avoid equating a browser's rounded box hit testing with visible clipping.
      assert(clipping.radius >= 8 && clipping.cornerDifference < 24 && clipping.edgeDifference > 30, JSON.stringify(clipping))
      assert.equal(clipping.contentWidth, clipping.viewportWidth)
      const wait = page.getByRole('radio', { name: '等待' }).or(page.getByRole('button', { name: '等待' }))
      await wait.click()
      const pending = page.getByRole('button', { name: '准备预览' })
      await expect(pending).toHaveAttribute('data-pending', /.*/)
      if (library === 'glass') {
        await expect(pending).toHaveAttribute('aria-busy', 'true')
        assert.equal(await pending.locator('svg').evaluate(icon => getComputedStyle(icon).animationName), 'none')
        assert.equal(await page.locator('[data-dk-glass-motion]').count(), 0)
      }
      await title.press('Enter')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await screenshot('sample-' + library + '-320-rounded-preview-pending.png', true)
      return clipping
    })
  }
}
