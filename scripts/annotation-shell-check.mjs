import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkHeaderChildren } from './check-header-children.mjs'
import { checkFilteredGlassOverlay, checkGlassCardDrag, checkGlassCardSelection } from './check-glass-card-drag.mjs'

async function checkHeaderDrag(browser, baseUrl, touch) {
  const context = await browser.newContext({ viewport: { width: 1027, height: 1180 }, hasTouch: touch, isMobile: touch })
  try {
    const page = await context.newPage()
    await page.goto(baseUrl + '?mode=light#glass')
    const header = page.locator('.eu-suite-header')
    await header.locator('.eu-suite-material-layer').waitFor()
    const start = { x: 367, y: 46 }
    const isHeaderBackground = () => page.evaluate(point => {
      const hit = document.elementFromPoint(point.x, point.y)
      return !!hit?.closest('.eu-suite-header') && !hit.closest('a,button,input,select')
    }, start)
    assert(await isHeaderBackground(), 'The reported point must land on blank header space')
    const centers = () => header.evaluate(node => [
      node, ...['.eu-suite-material-layer', '.eu-suite-brand', '.dk-segments', '.eu-suite-doc-button', '.eu-suite-icon-button']
        .map(selector => node.querySelector(selector)),
    ].map(element => {
      const box = element.getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height }
    }))
    const cdp = touch ? await context.newCDPSession(page) : null
    const send = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
    const down = async () => {
      if (touch) await send('touchStart', start)
      else { await page.mouse.move(start.x, start.y); await page.mouse.down() }
    }
    const up = () => touch ? send('touchEnd') : page.mouse.up()
    const move = async (from, to) => {
      if (!touch) return page.mouse.move(to.x, to.y, { steps: 8 })
      for (let i = 1; i <= 8; i++) await send('touchMove', {
        x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8,
      })
    }

    const idle = await centers()
    await down()
    await page.waitForTimeout(550) // Reproduce holding the island before moving.
    await expect(header).toHaveAttribute('data-dk-glass-contact', '')
    const held = await centers()
    let previous = start
    for (const point of [{ x: 418, y: 47 }, { x: 518, y: 143 }, { x: 246, y: 146 }]) {
      await move(previous, point)
      await expect(header).toHaveAttribute('data-dk-glass-dragging', '')
      const positions = await centers()
      const dx = positions[0].x - held[0].x, dy = positions[0].y - held[0].y
      assert(dx * Math.sign(point.x - start.x) > 1)
      if (point.y > 100) {
        assert(dy > 1)
        assert(await page.evaluate(p => !document.elementFromPoint(p.x, p.y)?.closest('.eu-suite-header'), point))
      }
      // The common press scale can still be settling after a long frame.
      const scaleX = positions[0].width / held[0].width
      const scaleY = positions[0].height / held[0].height
      positions.forEach((p, i) => {
        const expectedX = positions[0].x + (held[i].x - held[0].x) * scaleX
        const expectedY = positions[0].y + (held[i].y - held[0].y) * scaleY
        assert(Math.abs(p.x - expectedX) < .15 && Math.abs(p.y - expectedY) < .15,
          'A header element moved out of alignment with its frame')
        assert(Math.abs(p.width - held[i].width * scaleX) < .15 && Math.abs(p.height - held[i].height * scaleY) < .15,
          'A header element changed size independently from its frame')
      })
      previous = point
    }
    await up()
    await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
    for (const [i, p] of (await centers()).entries()) {
      assert(Math.abs(p.x - idle[i].x) < .1 && Math.abs(p.y - idle[i].y) < .1)
    }

    if (touch) {
      await page.evaluate(() => scrollTo({ top: 420, behavior: 'instant' }))
      const before = await page.evaluate(() => scrollY)
      assert(await isHeaderBackground())
      await down()
      await move(start, { x: start.x + 1, y: 196 })
      await up()
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before - 50)
    } else {
      const guide = header.getByRole('button', { name: '接入项目' })
      const box = await guide.boundingBox()
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      await down()
      await move(start, point)
      await up()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toHaveCount(0)
      await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
      await page.mouse.move(point.x, point.y)
      await page.mouse.down()
      await expect(header).not.toHaveAttribute('data-dk-glass-contact', '')
      await expect(guide).toHaveAttribute('data-dk-glass-contact', '')
      await page.mouse.up()
      await expect(dialog).toBeVisible()
      assert(await dialog.evaluate(node => !node.closest('.eu-suite-header')))
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(guide).toBeFocused()
    }
    return { device: touch ? 'touch' : 'mouse', start, finalOutsidePoint: previous }
  } finally { await context.close() }
}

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
    await expect(grip).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(grip).toHaveCSS('border-top-width', '0px')
    await expect(grip).toHaveCSS('box-shadow', 'none')
    const arrows = await grip.evaluate(node =>
      ['::before', '::after'].map(side => getComputedStyle(node, side).borderRightWidth))
    assert(arrows.every(width => parseFloat(width) > 0))
    await page.mouse.down()
    await page.mouse.move(start.x + 42, y, { steps: 8 })
    await page.mouse.up()
    const afterDrag = await handle.boundingBox()
    assert(afterDrag.x > start.x + 15)
    await page.mouse.move(0, 0)
    await expect(grip).toHaveCSS('opacity', '0')
    await handle.focus()
    await page.keyboard.press('ArrowLeft')
    // Arrow keys now ease to the next split. Check the direction after
    // motion begins and report the settled displacement, not frame zero.
    await expect.poll(async () => (await handle.boundingBox()).x).toBeLessThan(afterDrag.x)
    await handle.evaluate(el => Promise.allSettled(el.previousElementSibling.getAnimations()
      .filter(a => a.transitionProperty === 'flex-grow').map(a => a.finished)))
    const afterKey = await handle.boundingBox()
    assert(afterKey.x < afterDrag.x)
    await expect(handle).toHaveCSS('outline-style', 'solid')
    return { paint, idleLine: start.width, pointerDelta: afterDrag.x - start.x, keyboardDelta: afterKey.x - afterDrag.x }
  })

  await check('glass-header-island-and-scroll', async () => {
    const measurements = []
    for (const [width, height] of [[1226, 1200], [1027, 1180], [320, 700], [640, 340]]) {
      await fresh(width, height, baseUrl + '?mode=dark#glass')
      const header = page.locator('.eu-suite-header')
      const idle = await header.evaluate(node => {
        const r = node.getBoundingClientRect()
        const lens = node.querySelector('.eu-suite-material-layer')
        const styles = getComputedStyle(lens)
        return { x: r.left, y: r.y, right: window.innerWidth - r.right,
          radii: [styles.borderTopLeftRadius, styles.borderTopRightRadius, styles.borderBottomRightRadius, styles.borderBottomLeftRadius].map(parseFloat) }
      })
      assert(idle.y >= 4 && idle.x >= 6 && Math.abs(idle.x - idle.right) < 1)
      assert(idle.radii.every(r => r >= 12))
      if (width === 1226) {
        const rail = page.locator('.eu-document-scrollbar')
        await expect(rail).toHaveAttribute('data-has-overflow-y', '')
        const rect = await header.boundingBox()
        const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight + 120)
        await page.setViewportSize({ width, height: fullHeight })
        await expect(rail).not.toHaveAttribute('data-has-overflow-y', '')
        assert.deepEqual(await header.boundingBox(), rect, 'Hiding the document thumb moved the island')
        await page.setViewportSize({ width, height })
        await expect(rail).toHaveAttribute('data-has-overflow-y', '')
        const opener = page.getByRole('button', { name: '版面设置', exact: true })
        await opener.click()
        await expect(page.getByRole('dialog', { name: '版面设置' })).toBeVisible()
        assert.deepEqual(await header.boundingBox(), rect, 'Locking the document moved the island')
        await page.keyboard.press('Escape')
        await expect(opener).toBeFocused()
        assert.deepEqual(await header.boundingBox(), rect, 'Releasing the document lock moved the island')
      }
      await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }))
      const scrolled = await header.boundingBox()
      if (height > 440) assert(Math.abs(scrolled.y - idle.y) <= 1)
      else assert(scrolled.y + scrolled.height < 0)
      measurements.push({ width, height, ...idle, scrolledY: scrolled.y })
    }
    return measurements
  })

  await check('glass-header-content-follows-drag-outside-island', async () => {
    const browser = page.context().browser()
    return [await checkHeaderDrag(browser, baseUrl, false), await checkHeaderDrag(browser, baseUrl, true)]
  })

  await check('glass-header-children-drag-or-activate', async () => {
    const results = []
    for (const touch of [false, true]) for (const reduced of [false, true]) {
      results.push(await checkHeaderChildren(page.context().browser(), baseUrl, { touch, reduced }))
    }
    return results
  })

  await check('glass-gallery-cards-carry-content', async () => {
    await fresh(1226, 1200, baseUrl + '#glass')
    return checkGlassCardDrag(page)
  })

  await check('glass-gallery-field-press-preserves-narrow-selection', async () => {
    await fresh(390, 740, baseUrl + '?mode=light#glass')
    return checkGlassCardSelection(page)
  })

  await check('glass-filter-motion-keeps-dialog-and-hits', async () => {
    // The dialog is in row four. Keep both endpoints visible, since
    // filter motion deliberately skips cards restored outside the viewport.
    await fresh(1226, 1600, baseUrl + '#glass')
    return checkFilteredGlassOverlay(page)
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
