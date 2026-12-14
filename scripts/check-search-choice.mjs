import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

/** Enlarge the last result without moving the field or changing the selected ID. */
export async function checkChoiceReflow(options, shortMenu = false) {
  const option = options.last()
  const measure = () => option.evaluate(node => {
    const viewport = node.closest('.eu-scroll-viewport')
    const row = node.getBoundingClientRect(), view = viewport.getBoundingClientRect()
    return { id: node.id, selected: node.getAttribute('aria-selected'), height: row.height,
      visible: row.y >= view.y - 1 && row.bottom <= view.bottom + 1,
      tall: row.height > view.height, atStart: Math.abs(row.top - view.top) <= 1,
      canReachEnd: viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop >= row.bottom - view.bottom - 1 }
  })
  const before = await measure()
  const type = '[role="option"][aria-selected="true"] :is(span,code,strong,p)'
  const style = await options.page().addStyleTag({ content: type + ' { line-height:2.5 !important }' })
  try {
    await expect.poll(measure).toMatchObject({ id: before.id, selected: 'true', visible: true })
    assert((await measure()).height > before.height + 1, 'Result typography should increase its height')
    if (shortMenu) {
      // The page was scrolled after opening. Keep its position when even
      // one enlarged result exceeds the space below the search field.
      await style.evaluate((el, type) => {
        el.textContent = type + ' { font-size:1.875rem !important; line-height:1.65 !important }'
      }, type)
      await expect.poll(measure).toMatchObject({ id: before.id, selected: 'true', tall: true, atStart: true, canReachEnd: true })
    }
  } finally {
    await style.evaluate(node => node.remove())
  }
}

/** Check the painted cue and the ARIA choice on the same keyboard step. */
export async function checkSearchChoice(options, reduced) {
  const rows = await options.evaluateAll((nodes, reduced) => nodes.map(node => {
    const cue = getComputedStyle(node)
    const selected = node.getAttribute('aria-selected') === 'true'
    const rect = node.getBoundingClientRect()
    const view = node.closest('.eu-scroll-viewport').getBoundingClientRect()
    return { selected, image: cue.backgroundImage,
      visible: rect.y >= view.y - 1 && rect.bottom <= view.bottom + 1, motion: cue.animationName,
      retiring: !selected && node.getAnimations().some(a => a.transitionProperty === 'background-color'),
      moving: reduced && node.getAnimations({ subtree: true }).some(a => a.playState === 'running') }
  }), reduced)
  const [current] = rows.filter(row => row.selected)
  assert.equal(rows.filter(row => row.selected).length, 1)
  assert(rows.every(row => row.image === 'none'), 'Search options must not paint leading bars')
  assert.equal(current.motion, 'none')
  assert(current.visible && !rows.some(row => row.retiring || row.moving), JSON.stringify(rows))
  // The global palette eases the chosen background in; wait for actual paint.
  await expect.poll(() => options.evaluateAll(nodes => {
    const chosen = nodes.find(node => node.getAttribute('aria-selected') === 'true')
    const fill = getComputedStyle(chosen).backgroundColor
    return fill !== 'rgba(0, 0, 0, 0)' && nodes.every(node => node === chosen || getComputedStyle(node).backgroundColor !== fill)
  })).toBe(true)
}
