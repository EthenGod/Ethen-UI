/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

// Only the meter itself owns a lens. Replacing the SVG digits or the
// non-interactive line-wrap copy cannot add or remove a surface.
function editorDecoration(record) {
  const target = record.target
  if (target.localName === 'text') return target.parentElement?.classList.contains('eu-meter-digits')
  if (target.localName === 'g') return target.classList.contains('eu-meter-digits')
  if (target.localName !== 'span' || record.addedNodes.length + record.removedNodes.length !== 1) return false
  const node = record.addedNodes[0] ?? record.removedNodes[0]
  if (node.classList?.contains('eu-textarea-flow')) return target.classList.contains('eu-textarea-frame')
  // Temporary fragments are siblings of the text in a mirror block.
  if ((node.localName === 'i' && node.hasAttribute('data-copy')) || node.classList?.contains('eu-reflow-previous'))
    return target.parentElement?.parentElement?.classList.contains('eu-textarea-flow')
  return false
}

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
    if (editorDecoration(from)) {
      kept ??= records.slice(0, i)
    } else if (from.target.localName === 'tbody' && to?.target === from.target &&
        from.removedNodes.length === 1 && !from.addedNodes.length &&
        to.addedNodes.length === 1 && !to.removedNodes.length &&
        from.removedNodes[0] === to.addedNodes[0] && from.removedNodes[0].localName === 'tr') {
      kept ??= records.slice(0, i)
      i++
    } else kept?.push(from)
  }
  return kept ?? records
}
