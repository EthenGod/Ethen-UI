// Measure line fragments, not just block height. Two lines can stay two
// lines while the words at their ends change places.
type Lines = { viewport: number; width: number; text: string; breaks: string }
type Transition = { direction: number; stop: () => void }

export function observeTextReflow(root: HTMLElement, blocked: () => boolean) {
  if (typeof ResizeObserver === 'undefined' || !root.animate) return
  const samples = new Map<HTMLElement, Lines>()
  const transitions = new Map<HTMLElement, Transition>()
  const range = document.createRange()

  function transfer(node: HTMLElement, before: Lines, direction: number) {
    // A continuous drag may change the line endings every second frame.
    // Let the live text keep flowing without dimming it again on each tick.
    const active = transitions.get(node)
    if (active?.direction === direction) return
    active?.stop()
    const old = document.createElement(node.localName)
    old.className = 'eu-reflow-out'
    old.setAttribute('aria-hidden', 'true')
    old.inert = true
    old.dataset.copy = before.text
    old.style.width = before.width + 'px'
    node.after(old)
    const leave = old.animate([
      { translate: '0px', opacity: 1 }, { translate: direction * 12 + 'px', opacity: 0 },
    ], { duration: 105, easing: 'ease-in', fill: 'forwards' })
    const enter = node.animate([
      { translate: -direction * 12 + 'px', opacity: 0 },
      { translate: -direction * 7 + 'px', opacity: .12, offset: .32 },
      { translate: '0px', opacity: 1 },
    ], { duration: 185, easing: 'ease-out' })
    leave.id = 'eu-responsive-text-out'
    enter.id = 'eu-responsive-text-in'
    const stop = () => {
      leave.cancel()
      enter.cancel()
      old.remove()
      transitions.delete(node)
    }
    transitions.set(node, { direction, stop })
    enter.onfinish = () => { if (transitions.get(node)?.stop === stop) stop() }
  }

  function stop() {
    for (const active of transitions.values()) active.stop()
  }
  function reset() {
    stop()
    samples.clear()
  }
  const observer = new ResizeObserver(entries => {
    if (blocked()) return reset()
    const changes: Array<() => void> = []
    for (const entry of entries) {
      const node = entry.target as HTMLElement
      const rect = node.getBoundingClientRect()
      const before = samples.get(node)
      if (!entry.contentRect.width || rect.bottom <= 0 || rect.top >= innerHeight) {
        samples.delete(node)
        continue
      }
      range.selectNodeContents(node)
      const breaks = Array.from(range.getClientRects(), line => Math.round(line.width)).join(',')
      const text = node.textContent ?? ''
      samples.set(node, { viewport: innerWidth, width: entry.contentRect.width, text, breaks })
      if (!before || before.text !== text || before.breaks === breaks) continue
      // A buffered stack change may commit after the last resize event.
      const delayed = Math.abs(before.width - entry.contentRect.width) > 150
      const direction = Math.sign(innerWidth - before.viewport) ||
        (delayed ? Math.sign(before.width - entry.contentRect.width) : 0)
      if (!direction) continue
      changes.push(() => transfer(node, before, direction))
    }
    for (const apply of changes) apply()
  })
  for (const node of root.querySelectorAll('.eu-reading-spread .eu-reflow-text, .eu-proof-figure .eu-reflow-text')) observer.observe(node)
  return { reset, stop, dispose() { observer.disconnect(); reset() } }
}
