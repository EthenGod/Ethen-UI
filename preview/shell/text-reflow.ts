// Keep the original text node intact for selection, shaping and accessibility.
// Measure only these short samples, and only when the line fragments change.
type Glyph = { start: number; end: number; row: number; left: number; right: number }
type Lines = { viewport: number; width: number; text: string; shape: string; glyphs: Glyph[]; height: number }
const highlight = 'eu-reflow-moving'

export function observeTextReflow(root: HTMLElement, blocked: () => boolean) {
  if (typeof ResizeObserver === 'undefined' || !root.animate || !CSS.highlights ||
      typeof Highlight === 'undefined' || !Intl.Segmenter) return
  const samples = new Map<HTMLElement, Lines>()
  const transitions = new Map<HTMLElement, () => void>()
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const range = document.createRange()
  const hidden = new Highlight()
  const contrast = matchMedia('(forced-colors: active)')

  function measure(text: Text, rect: DOMRect, height: number) {
    const glyphs: Glyph[] = []
    let first = 0
    for (const { index, segment } of segmenter.segment(text.data)) {
      const end = index + segment.length
      range.setStart(text, index)
      range.setEnd(text, end)
      const box = range.getBoundingClientRect()
      if (!index) first = box.top
      glyphs.push({ start: index, end, row: Math.round((box.top - first) / height),
        left: box.left - rect.left, right: box.right - rect.left })
    }
    return glyphs
  }

  function transfer(node: HTMLElement, source: Text, before: Lines, after: Lines, direction: number) {
    transitions.get(node)?.()
    const masks: Range[] = []
    const fragments: { copy: HTMLElement; animation: Animation }[] = []
    function paint(fragment: Glyph, entering: boolean) {
      const copy = document.createElement('i')
      copy.className = entering ? 'eu-reflow-in' : 'eu-reflow-out'
      copy.setAttribute('aria-hidden', 'true')
      copy.inert = true
      copy.dataset.copy = after.text.slice(fragment.start, fragment.end)
      copy.style.left = fragment.left + 'px'
      copy.style.top = fragment.row * after.height + 'px'
      copy.style.width = (fragment.right - fragment.left) + 'px'
      node.after(copy)
      // Clip to the actual run so the slide never paints over its neighbors.
      const dx = (entering ? -direction : direction) * Math.min(6, (fragment.right - fragment.left) / 3)
      const offset = { translate: dx + 'px', opacity: entering ? .28 : 0,
        clipPath: `inset(0 ${Math.max(0, dx)}px 0 ${Math.max(0, -dx)}px)` }
      const rest = { translate: '0px', opacity: 1, clipPath: 'inset(0)' }
      const animation = copy.animate(entering ? [offset, rest] : [rest, offset],
        { duration: entering ? 150 : 90, easing: 'ease-out', fill: 'forwards' })
      animation.id = entering ? 'eu-responsive-text-in' : 'eu-responsive-text-out'
      fragments.push({ copy, animation })
    }

    for (let i = 0; i < after.glyphs.length; i++) {
      const from = { ...before.glyphs[i] }, to = { ...after.glyphs[i] }
      if (from.row === to.row) continue
      // Adjacent graphemes crossing the same two lines form one run.
      while (before.glyphs[i + 1]?.row === from.row && after.glyphs[i + 1].row === to.row) {
        i++
        for (const [run, next] of [[from, before.glyphs[i]], [to, after.glyphs[i]]]) {
          run.end = next.end
          run.left = Math.min(run.left, next.left)
          run.right = Math.max(run.right, next.right)
        }
      }
      if (!after.text.slice(to.start, to.end).trim() || to.right <= to.left) continue
      // Widening often fills the old slot immediately with the next word.
      // In that case leave the new occupant alone and animate just the arrival.
      if (!after.glyphs.some(g => g.row === from.row && g.right > from.left + .5 && g.left < from.right - .5)) paint(from, false)
      const mask = document.createRange()
      mask.setStart(source, to.start)
      mask.setEnd(source, to.end)
      masks.push(mask)
      hidden.add(mask)
      paint(to, true)
    }
    if (!fragments.length) return
    CSS.highlights.set(highlight, hidden)
    const stop = () => {
      for (const mask of masks) hidden.delete(mask)
      if (!hidden.size) CSS.highlights.delete(highlight)
      for (const { copy, animation } of fragments) {
        animation.cancel()
        copy.remove()
      }
      transitions.delete(node)
    }
    transitions.set(node, stop)
    fragments[fragments.length - 1].animation.onfinish = () => { if (transitions.get(node) === stop) stop() }
  }

  function stop() {
    for (const cancel of transitions.values()) cancel()
  }
  function reset() {
    stop()
    samples.clear()
  }
  const observer = new ResizeObserver(entries => {
    if (blocked() || contrast.matches) return reset()
    const changes: Array<() => void> = []
    for (const entry of entries) {
      const node = entry.target as HTMLElement
      const rect = node.getBoundingClientRect()
      const before = samples.get(node)
      const source = node.firstChild
      if (!rect.width || rect.bottom <= 0 || rect.top >= innerHeight || !(source instanceof Text) || source.nextSibling) {
        samples.delete(node)
        changes.push(() => transitions.get(node)?.())
        continue
      }
      range.selectNodeContents(source)
      const text = source.data
      const height = parseFloat(getComputedStyle(node).lineHeight)
      const shape = Array.from(range.getClientRects(), line => Math.round(line.width * 10)).join(',')
      if (before?.text === text && before.shape === shape && before.height === height) {
        before.viewport = innerWidth
        before.width = rect.width
        continue
      }
      const after = { viewport: innerWidth, width: rect.width, text, height, shape, glyphs: measure(source, rect, height) }
      samples.set(node, after)
      // A buffered stack change may commit after the final resize event.
      const direction = before && (Math.sign(innerWidth - before.viewport) ||
        (Math.abs(before.width - rect.width) > 150 ? Math.sign(before.width - rect.width) : 0))
      if (before && before.text === text && direction) changes.push(() => transfer(node, source, before, after, direction))
      else changes.push(() => transitions.get(node)?.())
    }
    for (const apply of changes) apply()
  })
  for (const node of root.querySelectorAll('.eu-reading-spread .eu-reflow-text, .eu-proof-figure .eu-reflow-text')) observer.observe(node)
  return { reset, stop, dispose() { observer.disconnect(); reset() } }
}
