import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkDataTable({ page, touch, card, click }) {
  const table = card('table').getByRole('table', { name: '影集列表' })
  const count = table.getByRole('button', { name: '张数' })
  const first = table.locator('tbody tr').first()
  const all = table.getByLabel('选择全部可用行')
  await expect(all).toHaveJSProperty('indeterminate', true)
  await expect(all.locator('+ span')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(table.locator('th[aria-sort=ascending]')).toHaveText('影集')
  await expect(table.locator('th:not([aria-sort]) .eu-column-sort svg')).toHaveCount(0)
  // Put the header and first row just inside the viewport. The selected
  // row travels below the fold and must not disappear on the first frame.
  if (!touch) await table.evaluate(node => window.scrollBy({
    top: node.getBoundingClientRect().top - (window.innerHeight - 100), behavior: 'instant',
  }))
  // Sample committed row movement before a slow renderer can finish the transition.
  await table.evaluate((node, resize) => {
    // Change row height after mount, as when text wraps. The first frame
    // must use the current geometry, even if the viewport scrolls on click.
    const before = new Map()
    if (resize) {
      node.style.scale = '.875'
      for (const row of node.tBodies[0].rows) row.style.height = '56.5px'
    }
    // Firefox switches the offsetParent of a transformed tr. Measure the
    // painted position relative to the same tbody on both sides of the sort.
    const rowTop = row => row.getBoundingClientRect().top - node.tBodies[0].getBoundingClientRect().top
    for (const row of node.tBodies[0].rows) before.set(row, rowTop(row))
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const rows = Array.from(node.tBodies[0].rows)
      const moves = rows.flatMap(row => row.getAnimations().filter(animation =>
        animation.effect.getKeyframes().some(frame => frame.transform?.includes('translateY'))))
      node.movingRows = moves.length
      // Seek the real sort animation, independent of screenshot/CI timing.
      // A single line of text is about 20px tall.
      node.readable = true
      node.startError = 0
      if (!moves.length) return
      // Even one-row moves must respond within the first two frames.
      for (const move of moves) {
        move.currentTime = 0
        const row = move.effect.target
        const start = row.getBoundingClientRect().top
        node.startError = Math.max(node.startError, Math.abs(rowTop(row) - before.get(row)))
        move.currentTime = 32
        if (Math.abs(move.effect.target.getBoundingClientRect().top - start) < 1) node.readable = false
      }
      for (let ms = 0; ms <= 305; ms += 10) {
        for (const move of moves) move.currentTime = ms
        const tops = rows.filter(row => Number(getComputedStyle(row).opacity) > .08)
          .map(row => row.getBoundingClientRect().top).sort((a, b) => a - b)
        const visible = rows.some(row => Number(getComputedStyle(row).opacity) > .8)
        if (!visible || tops.some((top, i) => i && top - tops[i - 1] < 20)) node.readable = false
      }
      node.rowMoves = moves
      for (const move of moves) {
        move.pause()
        move.currentTime = 80
      }
    })
    observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-sort'] })
  }, !touch)
  await click(count)
  await expect(first).toHaveText('街景32')
  const movingRows = await table.evaluate(node => node.movingRows)
  if (touch) assert.equal(movingRows, 0)
  else {
    assert.equal(movingRows, 4)
    assert(await table.evaluate(node => node.startError < .1), 'sorting started from stale row positions')
    assert(await table.evaluate(node => node.readable), 'sorting eclipsed or stacked row labels')
    // Hold the actual transforms while entering forced colours. Rows must
    // settle into the new DOM order and never resume these old moves.
    try {
      await page.emulateMedia({ forcedColors: 'active' })
      await expect.poll(() => table.evaluate(node => node.rowMoves.every(move => move.playState === 'idle'))).toBe(true)
      await expect(first).toHaveText('街景32')
      assert(await table.evaluate(node => {
        const check = node.querySelector('tbody input:checked + span svg')
        return check && getComputedStyle(check).color === getComputedStyle(check.parentNode).color
      }), 'table ticks must use the system highlight foreground')
    } finally {
      await page.emulateMedia({ forcedColors: 'none' })
      await table.evaluate(node => { delete node.rowMoves })
    }
    await table.evaluate(node => {
      node.style.removeProperty('scale')
      for (const row of node.tBodies[0].rows) row.style.removeProperty('height')
    })
  }
  await expect(table.locator('[aria-sort]')).toHaveAttribute('aria-sort', 'descending')
  // A direction change animates the ink inside a stationary slot. Wait for
  // the independent column-entry animation before sampling the transition.
  await count.evaluate(async button => {
    const icon = button.querySelector('svg')
    await Promise.allSettled(icon.getAnimations().map(animation => animation.finished))
    const centered = () => {
      const box = icon.getBoundingClientRect()
      const slot = icon.parentElement.getBoundingClientRect()
      const hit = button.getBoundingClientRect()
      return Math.abs(box.left + box.width / 2 - slot.left - slot.width / 2) < .6 &&
        Math.abs(box.top + box.height / 2 - hit.top - hit.height / 2) < .6
    }
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const transitions = icon.getAnimations({ subtree: true }).filter(move => move.transitionProperty)
      for (const move of transitions) move.currentTime = 85
      button.directionSample = { centered: centered(), animated: transitions.length > 0 }
    })
    observer.observe(button.closest('th'), { attributeFilter: ['aria-sort'] })
  })
  await click(count)
  assert.deepEqual(await count.evaluate(button => button.directionSample), { centered: true, animated: !touch })
  await expect(first).toHaveText('海岸7')
  await expect(table.locator('[aria-sort]')).toHaveAttribute('aria-sort', 'ascending')
  await click(count)
  await expect(first).toHaveText('街景32')
  await expect(table.locator('th[aria-sort=descending] .eu-column-sort svg')).toHaveCount(1)
  await expect(table.locator('th:not([aria-sort]) .eu-column-sort svg')).toHaveCount(0)
  await expect(table.getByLabel('选择海岸')).toBeChecked()
  await table.evaluate(node => {
    const ticks = Array.from(node.querySelectorAll('input:not(:checked) + span path'))
    const offset = el => parseFloat(getComputedStyle(el).strokeDashoffset)
    node.strokes = ticks.map(offset)
    const observer = new MutationObserver(() => {
      observer.disconnect()
      // A single color interpolates all four edges. The path retains
      // its own foreground throughout the draw, even for select-all.
      node.edges = ticks.map(tick => {
        const box = tick.closest('span')
        const edges = box.getAnimations().filter(move => /^(color|border-.*-color)$/.test(move.transitionProperty))
        for (const edge of edges) edge.currentTime = 85
        const style = getComputedStyle(box)
        return { count: edges.length, border: style.borderLeftColor, color: style.color, ink: getComputedStyle(tick).stroke }
      })
      node.drawing = ticks.map(tick => {
        const draw = tick.getAnimations().find(move => move.transitionProperty === 'stroke-dashoffset')
        if (!draw) return null
        draw.currentTime = 85
        const middle = offset(tick)
        draw.finish()
        return middle
      })
    })
    observer.observe(node, { subtree: true, attributes: true, attributeFilter: ['data-selected'] })
  })
  await click(all)
  await expect(table.locator('tbody input:checked')).toHaveCount(4)
  const { strokes, drawing, edges } = await table.evaluate(({ strokes, drawing, edges }) => ({ strokes, drawing, edges }))
  for (const edge of edges) {
    assert(edge.count <= (touch ? 0 : 1), JSON.stringify(edge))
    assert.equal(edge.border, edge.color)
    assert.notEqual(edge.ink, edge.color)
  }
  assert.equal(strokes.length, 4)
  for (const [i, middle] of drawing.entries()) {
    if (touch) assert.equal(middle, null)
    else assert(middle > 0 && middle < strokes[i], JSON.stringify(drawing))
  }
  await click(all)
  await expect(table.locator('tbody input:checked')).toHaveCount(0)
  await click(first.locator('td').nth(1))
  await expect(table.getByLabel('选择街景')).toBeChecked()
  if (!touch) {
    await expect(table.getByLabel('选择街景')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(table.getByLabel('选择山野')).toBeFocused()
  }
  await click(table.getByLabel('选择街景'))
  await expect(table.locator('tbody input:checked')).toHaveCount(0)
  if (!touch) {
    // Space can start in the table, outside it, or on the same checkbox.
    // Pointer takeover must never produce an extra activation on keyup.
    const row = table.getByLabel('选择街景')
    const outside = page.getByRole('switch', { name: '减少动态效果' })
    for (const start of [row, outside, all]) {
      await start.focus()
      await page.keyboard.down('Space')
      try {
        try {
          await all.hover()
          await page.mouse.down()
        } finally { await page.keyboard.up('Space') }
        assert.equal(await table.locator('tbody input:checked').count(), 0)
        if (start === all) await row.hover()
      } finally { await page.mouse.up() }
      if (start !== all) {
        await expect(table.locator('tbody input:checked')).toHaveCount(4)
        await all.focus()
        await page.keyboard.press('Space')
      }
      await expect(table.locator('tbody input:checked')).toHaveCount(0)
    }
  }
  if (await page.evaluate(() => CSS.supports('overflow-anchor', 'none'))) {
    await expect(table.locator('tbody')).toHaveCSS('overflow-anchor', 'none')
  }
  const wrapped = await count.evaluate(button => {
    const line = button.parentElement
    const previous = line.style.maxWidth
    try {
      line.style.maxWidth = '40px'
      const range = document.createRange()
      range.selectNodeContents(button.firstChild)
      const hit = button.getBoundingClientRect()
      const ink = range.getBoundingClientRect()
      const surface = getComputedStyle(button, '::after')
      return {
        lines: range.getClientRects().length,
        contained: ink.top - hit.top > parseFloat(surface.top) && hit.bottom - ink.bottom > parseFloat(surface.bottom),
      }
    } finally {
      line.style.maxWidth = previous
    }
  })
  assert(wrapped.lines > 1 && wrapped.contained, 'Wrapped heading must stay inside its focus surface')
  // Inspecting the source must not reset a running example.
  await click(card('table').getByRole('button', { name: /放大 .* 预览/ }))
  const preview = page.locator('.eu-suite-enlarged table')
  const toolbar = page.locator('.eu-suite-inspector-toolbar')
  await click(preview.getByRole('button', { name: '张数' }))
  await click(preview.getByLabel('选择全部可用行').locator('..'))
  await expect(preview.locator('tbody input:checked')).toHaveCount(4)
  await click(toolbar.getByText('最小用法', { exact: true }))
  await expect(preview).toBeHidden()
  await expect(page.locator('pre.eu-suite-code')).toBeVisible()
  await click(toolbar.getByText('效果预览', { exact: true }))
  await expect(preview).toBeVisible()
  await expect(preview.locator('tbody input:checked')).toHaveCount(4)
  await expect(preview.locator('th[aria-sort="descending"]')).toHaveText('张数')
  await click(page.getByRole('button', { name: '关闭组件详情', exact: true }))
  await expect(preview).toHaveCount(0)
  return movingRows
}
