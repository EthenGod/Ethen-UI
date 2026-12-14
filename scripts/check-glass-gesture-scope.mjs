import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const contact = 'data-dk-glass-contact'
const dragging = 'data-dk-glass-dragging'
const zoom = node => {
  const id = node.style.getPropertyValue('--dk-glass-optics').match(/#([^")]+)/)?.[1]
  return id ? Number(document.getElementById(id)?.querySelector('feDisplacementMap')?.getAttribute('scale')) : null
}

export async function checkGlassGestureScope(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1200 }, deviceScaleFactor: 1.25 })
  try {
    await page.goto(base + '?mode=dark#glass')
    const favorite = page.getByRole('button', { name: '收藏 Ethen UI', exact: true })
    const foreground = page.locator('.eu-lg-surface-demo')
    const card = page.locator('[data-component="glass-surface"]')
    await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    const neighbors = page.locator('[data-component="glass-dialog"]')
    const matrix = () => favorite.evaluate(node => {
      const sample = el => {
        const box = el.getBoundingClientRect(), style = getComputedStyle(el)
        const id = el.style.getPropertyValue('--dk-glass-optics').match(/#([^")]+)/)?.[1]
        const filter = id && document.getElementById(id)?.querySelector('feDisplacementMap')
        return { x: box.x, y: box.y, width: box.width, scale: style.scale, translate: style.translate,
          pressure: filter ? Number(filter.getAttribute('scale')) : null, contact: el.hasAttribute('data-dk-glass-contact') }
      }
      const card = node.closest('[data-component]')
      return [node, node.closest('.eu-lg-surface-demo'), card, card.querySelector('.eu-suite-material-layer'),
        document.querySelector('[data-component="glass-dialog"]')].map(sample)
    })
    // Let the preceding click's spring finish before the next contact.
    await expect(favorite).not.toHaveAttribute('data-dk-glass-motion', '')
    const idle = await matrix()
    const hit = await favorite.boundingBox()
    const x = hit.x + hit.width / 2, y = hit.y + hit.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    let held
    try {
      await expect(favorite).toHaveAttribute(contact, '')
      if (idle[0].pressure) await expect.poll(() => favorite.evaluate(zoom)).toBeGreaterThan(idle[0].pressure)
      await page.mouse.move(x - 32, y + 6, { steps: 4 })
      await expect(favorite).toHaveAttribute(dragging, '')
      held = await matrix()
      assert.deepEqual(held.slice(1), idle.slice(1), 'Favorite cannot move or light the nested card, outer card, or neighbor: ' + JSON.stringify(held))
      await page.mouse.move(x, y, { steps: 3 })
    } finally { await page.mouse.up() }
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(favorite).not.toHaveAttribute('data-dk-glass-motion', '')

    // Directly dragging the inner surface carries the favorite as content, with one active layer.
    const mark = foreground.getByText('Ethen UI', { exact: true })
    const before = await matrix()
    const from = await mark.boundingBox()
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    try {
      await page.mouse.move(from.x + from.width / 2 - 65, from.y + from.height / 2 + 4, { steps: 5 })
      await expect(foreground).toHaveAttribute(dragging, '')
      assert.deepEqual(await matrix().then(rows => rows.map(row => row.contact)), [false, true, false, false, false])
      const actual = await matrix()
      const dx = actual[1].x + actual[1].width / 2 - before[1].x - before[1].width / 2
      assert(dx < -1)
      const expected = actual[1].x + (before[0].x - before[1].x) * actual[1].width / before[1].width
      assert(Math.abs(actual[0].x - expected) < .25)
      await expect(neighbors).not.toHaveAttribute(contact, '')
    } finally { await page.mouse.up() }
    await expect(foreground).not.toHaveAttribute('data-dk-glass-motion', '')
    if (idle[0].pressure) await expect.poll(() => favorite.evaluate(zoom)).toBe(idle[0].pressure)
    await favorite.focus()
    await page.keyboard.down(' ')
    try {
      await expect(favorite).toHaveAttribute(contact, '')
      if (idle[0].pressure) await expect.poll(() => favorite.evaluate(zoom)).toBeGreaterThan(idle[0].pressure)
      assert.deepEqual(await matrix().then(rows => rows.slice(1)), idle.slice(1))
    } finally { await page.keyboard.up(' ') }
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')

    // Both linked hit targets carry the frame, artwork, text and controls in a single pose.
    const header = page.locator('.eu-suite-header')
    await header.evaluate(el => {
      const ancestor = el.closest('.eu-suite-root')
      ancestor.setAttribute('data-eu-glass-host', 'group')
      ancestor.setAttribute('data-eu-glass-pair', '')
    })
    const boxSet = () => header.evaluate(node => {
      const box = el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y, width, height }
      }
      const label = node.querySelector('.eu-suite-brand-light')
      const text = document.createRange()
      text.selectNodeContents(label)
      const radio = node.querySelector('nav [role=radio][aria-checked=true]')
      return [node, node.querySelector('.eu-suite-header-material > .eu-suite-material-layer'),
        label, text, radio, node.querySelector('nav .dk-selection-pane'),
        node.querySelector('.eu-suite-header-actions button')].map(box)
    })
    const close = (a, b) => Math.abs(a - b) < .08
    function assertLocked(before, actual) {
      const [base, ...children] = before
      const [frame, ...positions] = actual
      const sx = frame.width / base.width, sy = frame.height / base.height
      for (const [index, from] of children.entries()) {
        const to = positions[index]
        for (const [key, value] of Object.entries({
          x: frame.x + (from.x - base.x) * sx, y: frame.y + (from.y - base.y) * sy,
          width: from.width * sx, height: from.height * sy,
        })) assert(close(to[key], value), 'Content ' + index + ' drifted on ' + key + ': ' + to[key] + ' vs ' + value)
      }
      return [sx, sy]
    }
    const selected = header.getByRole('radio', { name: '液态玻璃' })
    const brand = header.getByRole('link', { name: 'Ethen UI 首页' })
    for (const linked of [selected, brand]) {
      await linked.hover()
      const before = await boxSet()
      const hit = await linked.boundingBox()
      const x = hit.x + hit.width / 2, y = hit.y + hit.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      try {
        await expect(header).toHaveAttribute(contact, '')
        await expect.poll(async () => (await boxSet())[0].height / before[0].height).toBeGreaterThan(1.008)
        // The drag captures its base on the first move beyond the threshold.
        // A press can still be growing when it first crosses 1.008.
        await expect.poll(() => header.evaluate(async node => {
          const held = node.getBoundingClientRect()
          for (let i = 0; i < 3; i++) {
            await new Promise(requestAnimationFrame)
            const box = node.getBoundingClientRect()
            if (box.width !== held.width || box.height !== held.height) return false
          }
          return true
        })).toBe(true)
        const heldScale = assertLocked(before, await boxSet())
        for (const [dx, dy] of [[60, 2], [-53, 0], [4, 44]]) {
          await page.mouse.move(x + dx, y + dy, { steps: 5 })
          await expect(header).toHaveAttribute(dragging, '')
          await expect(linked).not.toHaveAttribute('data-dk-glass-motion', '')
          await expect(page.locator('[' + contact + ']')).toHaveCount(1)
          await expect(page.locator('.eu-suite-root')).not.toHaveAttribute(contact, '')
          const actual = await boxSet()
          const [sx, sy] = assertLocked(before, actual)
          if (dy > 30) assert(sy > heldScale[1] + .0004 && sx < heldScale[0] - .00007)
          if (Math.abs(dx) > 50) {
            const travel = actual[0].x + actual[0].width / 2 - before[0].x - before[0].width / 2
            assert(Math.sign(travel) === Math.sign(dx) && Math.abs(travel) > 1)
          }
        }
      } finally { await page.mouse.up() }
      assertLocked(before, await boxSet())
      await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
      assertLocked(before, await boxSet())
    }

    const title = page.getByRole('textbox', { name: '文档标题' })
    await title.fill('abcdefghijklmnop')
    await title.hover()
    const field = await title.boundingBox()
    await page.mouse.move(field.x + 12, field.y + field.height / 2)
    await page.mouse.down()
    try {
      await page.mouse.move(field.x + 90, field.y + field.height / 2, { steps: 6 })
      await expect(page.locator('.eu-reading-spread')).not.toHaveAttribute(contact, '')
      assert(await title.evaluate(el => el.selectionEnd > el.selectionStart))
    } finally { await page.mouse.up() }
    return { favorite: held[0], backgroundLayersUnchanged: 4, foregroundCarriesContent: true,
      focusedKeyLightsForeground: true, headerReceivers: 1, linkedContentStaysInFrame: true, nativeSelection: true }
  } finally { await page.close() }
}

export async function checkReadingPreviewEdge(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1200 }, reducedMotion: 'reduce' })
  const rows = []
  const css = node => {
    const s = getComputedStyle(node)
    return { edge: s.borderColor, outline: s.outlineStyle, ring: s.outlineColor, filter: s.backdropFilter, shadow: s.boxShadow }
  }
  try {
    for (const mode of ['dark', 'light']) for (const scene of ['ribbon', 'blue', 'neutral']) {
      await page.goto(base + '?mode=' + mode + '&scene=' + scene + '#glass')
      const preview = page.getByRole('button', { name: '阅读预览', exact: true })
      await expect(preview).toBeVisible()
      const rest = await preview.evaluate(css)
      assert.equal(rest.edge, 'rgba(0, 0, 0, 0)')
      await preview.hover()
      const hover = await preview.evaluate(css)
      assert.equal(hover.edge, rest.edge)
      await preview.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(preview).toBeFocused()
      const key = await preview.evaluate(css)
      assert.equal(key.edge, rest.edge)
      assert.equal(key.outline, 'solid')
      assert.equal(key.ring, await preview.evaluate(el => {
          const sample = document.createElement('span')
          sample.style.color = 'color-mix(in srgb, var(--dk-text) 76%, transparent)'
          el.append(sample)
          const color = getComputedStyle(sample).color
          sample.remove()
          return color
        }))
      assert.notEqual(key.shadow, rest.shadow)
      const save = page.getByRole('button', { name: '保存更改', exact: true })
      await save.hover()
      const saveStyle = await save.evaluate(css)
      assert.equal(saveStyle.edge, rest.edge, 'The gallery save button and reading preview share the same primary edge')
      const drawer = page.getByRole('button', { name: '版面设置', exact: true })
      assert.notEqual((await drawer.evaluate(css)).edge, rest.edge, 'The separate outline action keeps its visible edge')
      rows.push({ mode, scene, rest, hover, key, save: saveStyle })
      if (scene === 'ribbon') {
        await drawer.click()
        const sheet = page.getByRole('dialog', { name: '版面设置' })
        const apply = sheet.getByRole('button', { name: '应用排版', exact: true })
        await expect(apply).toHaveAttribute('data-variant', 'primary')
        assert.equal((await apply.evaluate(css)).edge, rest.edge)
        await page.keyboard.press('Escape')
        await expect(sheet).not.toBeVisible()
        const opener = page.getByRole('button', { name: '接入项目', exact: true })
        await opener.click()
        const guide = page.getByRole('dialog')
        const download = guide.getByRole('link', { name: /下载组件库/ })
        await expect(download).toHaveAttribute('data-variant', 'primary')
        await expect(download).toHaveAttribute('download', '')
        assert.equal((await download.evaluate(css)).edge, rest.edge)
        assert.notEqual((await download.evaluate(css)).filter, 'none', 'The primary link uses the same glass backdrop')
        await expect(guide.getByRole('button', { name: '复制代码' })).toHaveAttribute('data-variant', 'outline')
        await page.keyboard.press('Escape')
        await expect(guide).not.toBeVisible()
      }
    }
    await page.emulateMedia({ forcedColors: 'active' })
    const preview = page.getByRole('button', { name: '阅读预览', exact: true })
    await expect(preview).toBeFocused()
    assert.equal((await preview.evaluate(css)).outline, 'solid')
    return rows
  } finally { await page.close() }
}
