/** Observe a text box whose wrapping controls an adjacent surface. */
export function watchContentSize(node: HTMLElement, measure: () => void) {
  const win = node.ownerDocument.defaultView
  if (win?.ResizeObserver) {
    const size = new win.ResizeObserver(measure)
    size.observe(node)
    return () => size.disconnect()
  }
  // Without size notifications, an edit, font load or window resize can
  // still change the number of lines. Do not poll the layout between edits.
  const text = new MutationObserver(measure)
  text.observe(node, { childList: true, characterData: true, subtree: true })
  const fonts = node.ownerDocument.fonts
  fonts?.addEventListener('loadingdone', measure)
  win?.addEventListener('resize', measure)
  win?.visualViewport?.addEventListener('resize', measure)
  return () => {
    text.disconnect()
    fonts?.removeEventListener('loadingdone', measure)
    win?.removeEventListener('resize', measure)
    win?.visualViewport?.removeEventListener('resize', measure)
  }
}
