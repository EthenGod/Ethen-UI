/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

// React reorders a keyed row with a removal and an insertion in the
// same tbody. There is no change in surface membership. Only elide
// exact pairs: new rows, cross-body moves and nested edits stay visible.
/**
 * @param {MutationRecord[]} records
 * @returns {MutationRecord[]}
 */
export function surfaceChanges(records) {
  let kept
  for (let i = 0; i < records.length; i++) {
    const from = records[i], to = records[i + 1]
    if (from.target.localName === 'tbody' && to?.target === from.target &&
        from.removedNodes.length === 1 && !from.addedNodes.length &&
        to.addedNodes.length === 1 && !to.removedNodes.length &&
        from.removedNodes[0] === to.addedNodes[0] && from.removedNodes[0].localName === 'tr') {
      kept ??= records.slice(0, i)
      i++
    } else kept?.push(from)
  }
  return kept ?? records
}
