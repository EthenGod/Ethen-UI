// Keep the original text node intact for selection, shaping and accessibility.
// Measure only these short samples, and only when the line fragments change.
type Glyph = { start: number; end: number; row: number; left: number; right: number }
type Lines = { viewport: number; width: number; text: string; shape: string; glyphs: Glyph[]; height: number }
type Slide = { x: number; y: number; animation: Animation }
const overlaps = (lines: Lines, run: Glyph) =>
  lines.glyphs.some(g => g.row === run.row && g.right > run.left + .5 && g.left < run.right - .5)
const highlight = 'eu-reflow-moving'

export function observeTextReflow(root: HTMLElement, blocked: () => boolean, single = false) {
  if (typeof ResizeObserver === 'undefined' || !root.animate || !CSS.highlights ||
      typeof Highlight === 'undefined' || !Intl.Segmenter) return
  const samples = new Map<HTMLElement, Lines>()
  const transitions = new Map<HTMLElement, () => void>()
  const slides = new WeakMap<Glyph, Slide>()
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const range = document.createRange()
  const previous = new WeakMap<HTMLElement, { direction: number; fast: boolean }>()
  const contrast = matchMedia('(forced-colors: active)')

  function measure(text: Text, rect: DOMRect, height: number) {
    const glyphs: Glyph[] = []
    let first = 0, origin = rect.left
    for (const { index, segment } of segmenter.segment(text.data)) {
      const end = index + segment.length
      range.setStart(text, index)
      range.setEnd(text, end)
      const box = range.getBoundingClientRect()
      if (!index) {
        first = box.top
        // WebKit rounds the block and its inline fragments separately while
        // their parent moves. Use the local run origin for flush-left text.
        if (Math.abs(box.left - rect.left) < 2) origin = box.left
      }
      glyphs.push({ start: index, end, row: Math.round((box.top - first) / height),
        left: box.left - origin, right: box.right - origin })
    }
    return glyphs
  }

  function transfer(node: HTMLElement, source: Text, before: Lines, after: Lines, direction: number) {
    // A second wrap can move the newly arrived word into the previous slide.
    // During a burst keep one short offset for the entire surviving row.
    // A single reversal still starts at its painted position.
    const last = previous.get(node)
    const pending = transitions.has(node)
    // Coalesced resize events may skip several lines in one rendering frame.
    // A busy renderer may still have a pending slide after its nominal duration.
    const fast = Math.abs(after.viewport - before.viewport) > 52 ||
      Math.abs(after.width - before.width) > 150 ||
      (!!last && pending && (last.fast || direction === last.direction))
    previous.set(node, { direction, fast })
    const hidden = CSS.highlights.get(highlight) ?? new Highlight()
    // Sample the remaining offset before cancelling an interrupted move.
    // All measurements are local to the text block, excluding parent motion.
    const shifts = after.glyphs.map((to, i) => {
      const from = before.glyphs[i]
      if (from.row !== to.row) return null
      if (fast) return { x: Math.max(-4, Math.min(4, from.left - to.left)), y: 0 }
      const slide = slides.get(from)
      const remaining = slide ? 1 - (slide.animation.effect?.getComputedTiming().progress ?? 1) : 0
      return {
        x: from.left - to.left + (slide?.x ?? 0) * remaining,
        y: to.row * (before.height - after.height) + (slide?.y ?? 0) * remaining,
      }
    })
    transitions.get(node)?.()
    const duration = fast ? 55 : 150
    const masks: Range[] = []
    const fragments: { copy: HTMLElement; animation: Animation }[] = []
    function createCopy(fragment: Glyph, kind: 'in' | 'out' | 'move') {
      const copy = document.createElement('i')
      copy.className = 'eu-reflow-' + kind
      copy.setAttribute('aria-hidden', 'true')
      copy.inert = true
      copy.dataset.copy = after.text.slice(fragment.start, fragment.end)
      copy.style.left = fragment.left + 'px'
      copy.style.top = fragment.row * after.height + 'px'
      copy.style.width = (fragment.right - fragment.left) + 'px'
      node.after(copy)
      return copy
    }
    function paint(fragment: Glyph, entering: boolean) {
      const copy = createCopy(fragment, entering ? 'in' : 'out')
      // Reveal an arriving word only as the adjacent run makes room.
      const occupied = entering && overlaps(before, fragment) ? fragment.right - fragment.left : 0
      const dx = (entering ? -direction : direction) * Math.min(6, (fragment.right - fragment.left) / 3)
      const offset = { translate: dx + 'px', opacity: entering ? .28 : 0,
        clipPath: `inset(0 ${dx > 0 ? dx + occupied : 0}px 0 ${dx < 0 ? occupied - dx : 0}px)` }
      const rest = { translate: '0px', opacity: 1, clipPath: 'inset(0)' }
      const animation = copy.animate(entering ? [offset, rest] : [rest, offset],
        { duration: entering ? duration : 90, easing: 'ease-out', fill: 'forwards' })
      animation.id = entering ? 'eu-responsive-text-in' : 'eu-responsive-text-out'
      fragments.push({ copy, animation })
    }

    for (let i = 0; i < after.glyphs.length; i++) {
      const from = { ...before.glyphs[i] }, to = { ...after.glyphs[i] }
      const shift = shifts[i]
      if (shift && Math.hypot(shift.x, shift.y) < .5) continue
      const first = i
      // Keep shaped text together while adjacent graphemes travel as a unit.
      while (before.glyphs[i + 1]?.row === from.row && after.glyphs[i + 1].row === to.row) {
        if (shift && Math.abs(shifts[i + 1]!.x - shift.x) >= .5) break
        i++
        for (const [run, next] of [[from, before.glyphs[i]], [to, after.glyphs[i]]]) {
          run.end = next.end
          run.left = Math.min(run.left, next.left)
          run.right = Math.max(run.right, next.right)
        }
      }
      if (!after.text.slice(to.start, to.end).trim() || to.right <= to.left) continue
      const mask = document.createRange()
      mask.setStart(source, to.start)
      mask.setEnd(source, to.end)
      masks.push(mask)
      hidden.add(mask)
      if (shift) {
        const copy = createCopy(to, 'move')
        const animation = copy.animate({ translate: [`${shift.x}px ${shift.y}px`, '0px 0px'] },
          { duration, easing: 'ease-out', fill: 'forwards' })
        animation.id = 'eu-responsive-text-move'
        const slide = { ...shift, animation }
        for (let j = first; j <= i; j++) slides.set(after.glyphs[j], slide)
        fragments.push({ copy, animation })
      } else {
        if (!fast && !overlaps(after, from)) paint(from, false)
        paint(to, true)
      }
    }
    if (!fragments.length) return
    CSS.highlights.set(highlight, hidden)
    const stop = () => {
      for (const glyph of after.glyphs) slides.delete(glyph)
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
      if (!rect.width || !(source instanceof Text) || source.nextSibling) {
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
      if (before && before.text === text && direction && rect.bottom > 0 && rect.top < innerHeight) {
        changes.push(() => transfer(node, source, before, after, direction))
      } else changes.push(() => transitions.get(node)?.())
    }
    for (const apply of changes) apply()
  })
  if (single) observer.observe(root)
  else for (const node of root.querySelectorAll('.eu-reading-spread .eu-reflow-text, .eu-proof-figure .eu-reflow-text')) observer.observe(node)
  return { reset, stop, dispose() { observer.disconnect(); reset() } }
}
