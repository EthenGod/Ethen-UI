import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const active = '[data-dk-glass-contact]'
const title = (host, name) => host.getByRole('button', { name, exact: true })
const field = (host, name, role = 'textbox') => host.getByRole(role, { name, exact: true })

// Use the real gallery hit targets. The only modified DOM is the explicit
// boundary probe; normal and reduced interactions use production markup.
export async function checkGlassPhysicalAudit(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1200 } })
  const pack = page.locator(active)
  const audit = []
  async function hold(target, expected, observe) {
    await target.hover()
    await expect(pack).toHaveCount(0)
    const point = await target.boundingBox()
    assert(point && point.width && point.height)
    const x = point.x + point.width / 2, y = point.y + point.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    try {
      await expect(pack).toHaveCount(expected)
      if (expected === 1) assert.equal(await pack.evaluate(el => el.closest('[aria-hidden=true]')), null)
      if (observe) await observe({ x, y })
    } finally {
      await page.mouse.move(3, 3, { steps: 3 })
      await page.mouse.up()
      await expect(pack).toHaveCount(0)
    }
  }
  async function clean(dialog) {
    if (await dialog.isVisible()) await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  }
  try {
    await page.goto(base + '?mode=dark#glass')
    const cards = [
      ['glass-buttons', 'button', '保存更改', 1],
      ['glass-fields', 'textbox', '项目名称', 1],
      ['glass-fields', 'textbox', '工作空间', 0],
      ['glass-select', 'combobox', '导出画质', 1],
      ['glass-switch', null, '.eu-glass-switch:not([data-disabled])', 0],
      ['glass-slider', null, '.eu-slider-hit', 0],
      ['glass-segmented', 'radio', '周', 1],
      ['glass-surface', 'button', '收藏 Ethen UI', 1],
      ['glass-dialog', 'button', '新建项目', 1],
      ['glass-sheet', 'button', '打开侧边面板', 1],
      ['glass-tooltip', 'button', '复制', 1],
      ['glass-skeleton', 'button', '查看骨架', 1],
      ['glass-menu', 'button', '更多照片操作', 1],
      ['glass-table', 'button', '张数', 1],
      ['glass-dates', null, '.eu-date-open', 1],
      ['glass-navigation', 'button', '下一页', 1],
    ]
    const scaleOf = (face, pseudo = null) => face.evaluate((el, part) =>
      parseFloat(getComputedStyle(el, part).scale) || 1, pseudo)
    let controlScale
    for (const [name, role, label, receivers] of cards) {
      const card = page.locator('[data-component="' + name + '"]')
      const element = role ? field(card, label, role) : card.locator(label).first()
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      if (await card.locator('.eu-lg-theme').count())
        await card.locator('.eu-lg-theme > .dk-light-overlay').waitFor({ state: 'attached' })
      await hold(element, receivers, async () => {
        await expect(card).not.toHaveAttribute('data-dk-glass-contact', '')
        if (name === 'glass-buttons') {
          await expect.poll(() => scaleOf(pack)).toBeCloseTo(1.018, 3)
          controlScale = await scaleOf(pack)
        }
        // Pagination shares one optical track, but each button owns its spring.
        if (name === 'glass-navigation') await expect(element).toHaveAttribute('data-dk-glass-contact', '')
        if (name === 'glass-slider') await expect(card.locator('.dk-slider-control')).toHaveClass(/is-scrubbing/)
      })
      audit.push({ card: name, hit: label, receivers })
      if (role === 'combobox') await page.keyboard.press('Escape')
      // Menu triggers can open on pointer down, before the release outside.
      if (name === 'glass-menu' || name === 'glass-dates') {
        const popup = page.locator('.eu-collection-popup')
        if (await popup.isVisible()) await page.keyboard.press('Escape')
        await expect(popup).toHaveCount(0)
      }
    }

    // Compare with live surfaces, including the current theme's tint and edge.
    const material = selector => page.locator(selector).first().evaluate(el => {
      const s = getComputedStyle(el)
      return [s.backgroundColor, s.borderColor, s.boxShadow, s.getPropertyValue('--dk-glass-blur')]
    })
    assert.deepEqual(await material('.eu-table-frame'), await material('.dk-segments'))
    assert.deepEqual(await material('.eu-date-control'), await material('.dk-field input'))

    // Local springs deform only the painted foreground. Keep the editable
    // text, table row and month/day animation anchors in layout throughout.
    async function holdCell(selector, isCheck = false) {
      const cell = page.locator(selector).first()
      const surface = cell.locator('span').first()
      await cell.hover()
      const bounds = await cell.boundingBox()
      const width = await surface.evaluate(el => el.offsetWidth)
      const scale = isCheck ? 1 + .018 * bounds.width / width : controlScale
      await hold(cell, 1, async ({ x, y }) => {
        await expect(cell).toHaveAttribute('data-dk-glass-contact', '')
        await expect.poll(() => scaleOf(surface)).toBeCloseTo(scale, 3)
        if (!isCheck) {
          assert.equal(await scaleOf(surface, '::before'), 1)
          // An uncommitted press uses hover paint, not the selected fill.
          if (await cell.evaluate(el => el.matches('[aria-pressed=false],.eu-day:not([data-selected])'))) {
            const color = el => el.evaluate(node => getComputedStyle(node, '::before').backgroundColor)
            const selected = page.locator('.eu-day[data-selected] > span,.eu-month-options [aria-pressed=true] > span').first()
            assert.notEqual(await color(surface), await color(selected))
          }
        }
        await page.mouse.move(x + 16, y)
        await expect.poll(() => surface.evaluate(el => parseFloat(getComputedStyle(el).translate)))
          .toBeGreaterThan(isCheck ? 1 : .3)
        assert.deepEqual(await cell.boundingBox(), bounds)
        assert.equal(await cell.evaluate(el => el.style.getPropertyValue('--dk-glass-optics')), '')
      })
      await expect.poll(() => cell.evaluate(el => el.style.getPropertyValue('--eu-cell-scale'))).toBe('')
    }
    await holdCell('.eu-table-frame tbody .eu-row-check', true)
    await hold(page.locator('.eu-table-frame tbody tr').first(), 0)
    // A date segment shares the field's spring. Never stretch its focus wash separately.
    await hold(page.locator('.eu-date-part[data-type=day]'), 1, async () => {
      await expect(pack).toHaveClass(/eu-date-control/)
      await expect.poll(() => scaleOf(pack)).toBeCloseTo(controlScale, 3)
      assert.equal(await scaleOf(page.locator('.eu-date-part[data-type=day]'), '::before'), 1)
    })
    await page.locator('.eu-date-open').click()
    const calendar = page.locator('.eu-collection-popup .eu-calendar')
    await expect(calendar).toBeVisible()
    await holdCell('.eu-day[data-selected]')
    await holdCell('.eu-day:not([data-selected],[data-outside-month])')
    await calendar.locator('.eu-month-title').click()
    await expect(calendar).not.toHaveAttribute('data-folding', '')
    await holdCell('.eu-month-options button[aria-pressed=true]')
    await holdCell('.eu-month-options button[aria-pressed=false]')
    // Escape first returns to days, then dismisses the dialog.
    await page.keyboard.press('Escape')
    await expect(calendar.locator('.eu-month-options')).not.toBeVisible()
    await clean(calendar)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await hold(page.locator('.eu-table-frame .eu-row-check').first(), 0)
    await hold(page.locator('[data-component="glass-notes"] .eu-row-check'), 0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })

    const reading = page.locator('.eu-reading-spread')
    const paragraph = reading.locator('.eu-reading-text p').first()
    await paragraph.hover()
    const rect = await paragraph.boundingBox()
    await page.mouse.move(rect.x + 8, rect.y + 8)
    await page.mouse.down()
    try {
      await page.mouse.move(rect.x + 80, rect.y + 10, { steps: 8 })
      await expect(pack).toHaveCount(0)
      assert(await page.evaluate(() => getSelection().toString().length) > 1, 'Selectable prose has to remain selectable')
    } finally { await page.mouse.up() }

    const gallerySearch = field(page, '搜索组件', 'combobox')
    await hold(gallerySearch, 1, async () => {
      await expect(pack).toHaveClass(/eu-suite-glass-search/)
    })
    await gallerySearch.fill('按钮')
    const suggestion = page.locator('.eu-suite-suggestions').getByRole('option').first()
    await hold(suggestion, 0)
    await gallerySearch.press('Escape')
    await gallerySearch.fill('')
    await gallerySearch.press('Tab')

    const overlay = page.getByRole('dialog')
    await title(page, '接入项目').click()
    await hold(overlay.getByRole('link', { name: /下载组件库/ }), 0)
    await hold(title(overlay, '复制代码'), 1, async () => {
      await expect(page.locator('.dk-dialog')).not.toHaveAttribute('data-dk-glass-contact', '')
    })
    await hold(overlay.locator('pre.eu-suite-code'), 0)
    await clean(overlay)
    await title(page, '版面设置').click()
    await hold(title(overlay, '应用排版'), 1, async () => {
      await expect(page.locator('.dk-dialog')).not.toHaveAttribute('data-dk-glass-contact', '')
    })
    await clean(overlay)
    await title(page, '全局搜索').click()
    await hold(field(overlay, '全局搜索'), 0)
    await hold(overlay.getByRole('option').first(), 0)
    await clean(overlay)

    await title(page, '放大 GlassDialog 预览').click()
    const inspector = page.getByRole('dialog', { name: '模态弹窗', exact: true, includeHidden: true })
    await title(inspector, '新建项目').click()
    const nested = page.getByRole('dialog', { name: '新建项目', exact: true })
    await expect(page.locator('.eu-glass-overlay')).toHaveCount(2)
    await hold(field(nested, '项目名称'), 1, async () => {
      await expect(page.locator('.dk-dialog' + active)).toHaveCount(0)
      assert(await pack.evaluate(el => !el.closest('.eu-suite-inspector')))
    })
    await clean(nested)
    await clean(inspector)

    const topology = []
    for (const route of ['gallery', 'album']) {
      await page.goto(base + (route === 'album' ? '?sample&mode=dark#glass' : '?mode=light#glass'))
      const header = page.locator(route === 'album' ? '.eu-proof-header-surface' : '.eu-suite-header')
      const radio = field(header, '液态玻璃', 'radio')
      const nav = header.locator('nav')
      const id = await header.getAttribute('data-eu-glass-pair')
      const link = await nav.getAttribute('data-eu-glass-link')
      for (const [kind, receiver, name, value, count] of [
        ['production', null, null, null, 1],
        ['no parent permission', header, 'data-eu-glass-pair', null, 1],
        ['no source permission', nav, 'data-eu-glass-link', null, 1],
        ['other pair id', header, 'data-eu-glass-pair', 'other', 1],
        ['nearer surface', nav, 'data-eu-glass-host', 'surface', 1],
        ['modal boundary', nav, 'role', 'dialog', 1],
        ['portal boundary', nav, 'class', ((await nav.getAttribute('class')) ?? '') + ' eu-suite-overlay-target', 1],
        ['separate theme', nav, 'data-dk-theme', 'graphite-sky', 0],
      ]) {
        const previous = receiver ? await receiver.getAttribute(name) : null
        if (receiver) await receiver.evaluate((el, [attr, val]) => val === null ? el.removeAttribute(attr) : el.setAttribute(attr, val), [name, value])
        try {
          await hold(radio, count, async () => {
            if (kind === 'production') {
              await expect(header).toHaveAttribute('data-dk-glass-contact', '')
              await expect(radio).not.toHaveAttribute('data-dk-glass-motion', '')
            } else await expect(header).not.toHaveAttribute('data-dk-glass-contact', '')
          })
        } finally {
          if (receiver) await receiver.evaluate((el, [attr, val]) => val === null ? el.removeAttribute(attr) : el.setAttribute(attr, val), [name, previous])
        }
        topology.push({ route, id, link, kind, receivers: count })
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await hold(radio, 0)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    return { observedControls: audit, selectableProse: true, overlays: ['guide', 'drawer', 'spotlight', 'nested dialog'],
      inlineSearch: true, outcomes: topology }
  } finally { await page.close() }
}
