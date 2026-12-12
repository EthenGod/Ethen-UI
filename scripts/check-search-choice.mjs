import assert from 'node:assert/strict'

/** Check the painted cue and the ARIA choice on the same keyboard step. */
export async function checkSearchChoice(options, reduced) {
  const rows = await options.evaluateAll((nodes, reduced) => nodes.map(node => {
    const cue = getComputedStyle(node)
    const selected = node.getAttribute('aria-selected') === 'true'
    const rect = node.getBoundingClientRect()
    const view = node.closest('.eu-scroll-viewport').getBoundingClientRect()
    return { selected, marked: cue.backgroundImage.includes('radial-gradient') && cue.backgroundSize.includes('3px'),
      visible: rect.y >= view.y - 1 && rect.bottom <= view.bottom + 1, motion: cue.animationName,
      retiring: !selected && node.getAnimations().some(a => a.transitionProperty === 'background-color'),
      moving: reduced && node.getAnimations({ subtree: true }).some(a => a.playState === 'running') }
  }), reduced)
  const [current] = rows.filter(row => row.selected)
  assert.equal(rows.filter(row => row.marked).length, 1)
  assert(current?.marked && current.visible && !rows.some(row => row.retiring || row.moving), JSON.stringify(rows))
  assert.equal(current.motion, reduced ? 'none' : 'eu-search-mark-in')
}
