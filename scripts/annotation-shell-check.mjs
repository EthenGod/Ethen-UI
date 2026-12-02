import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkAnnotatedShell({ page, baseUrl, check, fresh }) {
  await check('default-selected-tab-reading-feedback-and-resize-handle', async () => {
    await fresh(1027, 1180, baseUrl + '?mode=dark#default')
    const nav = page.getByRole('navigation', { name: '组件库风格' })
    const selected = nav.getByRole('radio', { name: '默认风格' })
    const track = nav.locator('.eu-suite-segmented')
    const paint = await track.evaluate(node => {
      const indicator = getComputedStyle(node, '::before')
      return { shadow: indicator.boxShadow, fill: indicator.backgroundColor, track: getComputedStyle(node).backgroundColor }
    })
    assert(!paint.shadow.includes('inset'))
    assert.notEqual(paint.fill, paint.track)
    await page.getByRole('link', { name: 'Ethen UI 首页' }).focus()
    await page.keyboard.press('Tab')
    await expect(selected).toBeFocused()
    await expect(selected).toHaveCSS('outline-style', 'solid')
    const studio = page.getByRole('region', { name: '阅读排版试用' })
    const announcement = studio.getByRole('status')
    await expect(announcement).toBeEmpty()
    await studio.getByRole('button', { name: '版面设置' }).click()
    await page.getByRole('button', { name: '应用排版' }).click()
    await expect(announcement).toContainText('已应用标准行距')
    const srBounds = await announcement.boundingBox()
    assert(srBounds.width <= 1 && srBounds.height <= 1)

    const handle = page.getByRole('separator', { name: '调整演示分栏宽度' })
    const grip = handle.locator('.eu-resizable-grip')
    await handle.scrollIntoViewIfNeeded()
    await page.mouse.move(0, 0)
    await expect(grip).toHaveCSS('opacity', '0')
    const start = await handle.boundingBox()
    assert(start.width <= 2)
    const y = start.y + start.height / 2
    await page.mouse.move(start.x + 3, y)
    await expect(grip).toHaveCSS('opacity', '1')
    await page.mouse.down()
    await page.mouse.move(start.x + 42, y, { steps: 8 })
    await page.mouse.up()
    const afterDrag = await handle.boundingBox()
    assert(afterDrag.x > start.x + 15)
    await page.mouse.move(0, 0)
    await expect(grip).toHaveCSS('opacity', '0')
    await handle.focus()
    await page.keyboard.press('ArrowLeft')
    const afterKey = await handle.boundingBox()
    assert(afterKey.x < afterDrag.x)
    await expect(handle).toHaveCSS('outline-style', 'solid')
    return { paint, idleLine: start.width, pointerDelta: afterDrag.x - start.x, keyboardDelta: afterKey.x - afterDrag.x }
  })

  await check('glass-header-island-and-scroll', async () => {
    const measurements = []
    for (const [width, height] of [[1027, 1180], [320, 700], [640, 340]]) {
      await fresh(width, height, baseUrl + '?mode=dark#glass')
      const header = page.locator('.eu-suite-header')
      const idle = await header.evaluate(node => {
        const r = node.getBoundingClientRect()
        const lens = node.querySelector('.eu-suite-material-layer')
        const styles = getComputedStyle(lens)
        const shell = node.parentElement.getBoundingClientRect()
        return { x: r.left - shell.left, y: r.y, right: shell.right - r.right,
          radii: [styles.borderTopLeftRadius, styles.borderTopRightRadius, styles.borderBottomRightRadius, styles.borderBottomLeftRadius].map(parseFloat) }
      })
      assert(idle.y >= 4 && idle.x >= 6 && Math.abs(idle.x - idle.right) < 1)
      assert(idle.radii.every(r => r >= 12))
      await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }))
      const scrolled = await header.boundingBox()
      if (height > 440) assert(Math.abs(scrolled.y - idle.y) <= 1)
      else assert(scrolled.y + scrolled.height < 0)
      measurements.push({ width, height, ...idle, scrolledY: scrolled.y })
    }
    return measurements
  })

  await check('skip-past-header-with-enlarged-text', async () => {
    for (const library of ['default', 'glass']) {
      await fresh(320, 700, baseUrl + '#' + library)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
      const header = page.locator('.eu-suite-header')
      await expect.poll(() => header.evaluate(node => parseFloat(document.documentElement.style.getPropertyValue('--eu-gallery-header-height')) - node.offsetHeight)).toBe(0)
      const skip = page.getByRole('link', { name: '跳到组件展示' })
      await skip.focus()
      await skip.press('Enter')
      const section = page.locator('#components')
      await expect(section).toBeFocused()
      const gap = await section.evaluate(node => node.getBoundingClientRect().top - document.querySelector('.eu-suite-header').getBoundingClientRect().bottom)
      assert(gap >= 8 && gap <= 20, library + ' section clearance: ' + gap)
    }
  })
}
