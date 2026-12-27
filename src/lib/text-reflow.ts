// Keep the original text node intact for selection, shaping and accessibility.
// Measure only these short samples, and only when the line fragments change.
type Glyph = { start: number; end: number; row: number; left: number; right: number }
type Lines = { viewport: number; width: number; text: string; shape: readonly number[]; glyphs: Glyph[]; height: number }
type Slide = { x: number; y: number; animation: Animation }
const overlaps = (lines: Lines, run: Glyph) =>
  lines.glyphs.some(g => g.row === run.row && g.right > run.left + .5 && g.left < run.right - .5)
const highlight = 'eu-reflow-moving'

// Textarea mirrors already need these fragments to choose between a
// local wrap and a paragraph fade. Keep the reads in the same layout pass.
export function textRows(text: HTMLElement, range: Range) {
  range.selectNodeContents(text)
  return Array.from(range.getClientRects(), line => Math.round(line.width * 10))
}

export function createTextReflow(root: HTMLElement, finished?: () => void) {
  if (typeof ResizeObserver === 'undefined' || !root.animate || typeof CSS === 'undefined' || !CSS.highlights ||
      typeof Highlight === 'undefined' || !Intl.Segmenter) return
  // The native text underneath a field is painted in layout coordinates.
  // Keep its short-lived fragments on the same pixel grid, even during the
  // last fractional step of a slide. Reading samples keep compositor moves.
  const field = root instanceof HTMLTextAreaElement
  const offsetBy = (x: number, y = 0) => field
    ? { marginLeft: x + 'px', marginTop: y + 'px' }
    : { translate: x + 'px ' + y + 'px' }
  const samples = new Map<HTMLElement, Lines>()
  const transitions = new Map<HTMLElement, () => void>()
  const slides = new WeakMap<Glyph, Slide>()
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const range = document.createRange()
  const previous = new WeakMap<HTMLElement, { direction: number; fast: boolean }>()

  function measure(text: Text, rect: DOMRect, height: number, style: CSSStyleDeclaration, previous?: Glyph[]) {
    // The absolute mirror uses local CSS pixels. Ranges are reported after
    // ancestor transforms, including a dialog still scaling into place.
    const scaleX = field ? rect.width / parseFloat(style.width) || 1 : 1
    const scaleY = field ? rect.height / parseFloat(style.height) || 1 : 1
    const glyphs: Glyph[] = []
    let first = 0, origin = rect.left
    function sample(index: number, end: number) {
      range.setStart(text, index)
      range.setEnd(text, end)
      const box = range.getBoundingClientRect()
      if (!index) {
        first = box.top
        // WebKit rounds the block and its inline fragments separately while
        // their parent moves. Use the local run origin for flush-left text.
        if (Math.abs(box.left - rect.left) < 2) origin = box.left
      }
      const row = Math.round((box.top - first) / (height * scaleY))
      const prior = glyphs.at(-1)
      let left = (box.left - origin) / scaleX
      // WebKit can round adjoining ranges onto the same pixel. Start the
      // second fragment at the preceding edge instead of painting it twice.
      if (field && prior?.row === row && prior.right > left && prior.right - left <= 1) left = prior.right
      glyphs.push({ start: index, end, row, left, right: (box.right - origin) / scaleX })
    }
    // Reuse only grapheme boundaries. Font, zoom and wrapping can move
    // every ink box even when the underlying string is unchanged.
    if (previous) {
      for (const { start, end } of previous) sample(start, end)
    } else {
      for (const { index, segment } of segmenter.segment(text.data)) sample(index, index + segment.length)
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
    // Contiguous graphemes often share one slide. Sample its progress
    // once for this handoff only, then read afresh on the next resize.
    let sampled: Slide | undefined, remaining = 0
    const shifts = after.glyphs.map((to, i) => {
      const from = before.glyphs[i]
      if (from.row !== to.row) return null
      if (fast) return { x: Math.max(-4, Math.min(4, from.left - to.left)), y: 0 }
      const slide = slides.get(from)
      if (slide !== sampled) {
        sampled = slide
        remaining = slide ? 1 - (slide.animation.effect?.getComputedTiming().progress ?? 1) : 0
      }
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
      const offset = { ...offsetBy(dx), opacity: entering ? .28 : 0,
        clipPath: `inset(0 ${dx > 0 ? dx + occupied : 0}px 0 ${dx < 0 ? occupied - dx : 0}px)` }
      const rest = { ...offsetBy(0), opacity: 1, clipPath: 'inset(0)' }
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
        const animation = copy.animate([offsetBy(shift.x, shift.y), offsetBy(0)],
          { duration, easing: 'ease-out', fill: 'forwards' })
        animation.id = 'eu-responsive-text-move'
        const slide = { ...shift, animation }
        for (let j = first; j <= i; j++) slides.set(after.glyphs[j], slide)
        fragments.push({ copy, animation })
      } else {
        // A vacated line can now belong to the following paragraph.
        const displaced = field && from.row > after.glyphs.at(-1)!.row && node.parentElement?.nextElementSibling
        if (!fast && !displaced && !overlaps(after, from)) paint(from, false)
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
    const final = fragments[fragments.length - 1].animation
    final.onfinish = final.oncancel = () => {
      if (transitions.get(node) !== stop) return
      stop()
      finished?.()
    }
  }

  function stop() {
    for (const cancel of transitions.values()) cancel()
  }
  function reset() {
    stop()
    samples.clear()
  }

  // Measure a batch before starting any animations. For a resizable field
  // the direction of travel comes from the content box, not the window.
  function read(node: HTMLElement, viewport = innerWidth, fragments?: readonly number[]) {
    const rect = node.getBoundingClientRect()
    const before = samples.get(node)
    const source = node.firstChild
    if (!rect.width || !(source instanceof Text) || source.nextSibling) {
      samples.delete(node)
      return () => transitions.get(node)?.()
    }
    const text = source.data
    const style = getComputedStyle(node)
    const height = parseFloat(style.lineHeight)
    const shape = fragments ?? textRows(node, range)
    const sameText = before?.text === text
    if (sameText && before.height === height && before.shape.length === shape.length &&
        shape.every((width, index) => before.shape[index] === width)) {
      before.viewport = viewport
      before.width = rect.width
      return
    }
    const after = { viewport, width: rect.width, text, height, shape, glyphs: measure(source, rect, height, style, sameText ? before.glyphs : undefined) }
    samples.set(node, after)
    // A buffered stack change may commit after the final resize event.
    const direction = before && (Math.sign(viewport - before.viewport) ||
      (Math.abs(before.width - rect.width) > 150 ? Math.sign(before.width - rect.width) : 0))
    if (sameText && direction && rect.bottom > 0 && rect.top < innerHeight) {
      return () => transfer(node, source, before, after, direction)
    }
    return () => transitions.get(node)?.()
  }
  function discard(node: HTMLElement) {
    transitions.get(node)?.()
    samples.delete(node)
    previous.delete(node)
  }
  function retain(visible: Set<HTMLElement>) {
    for (const node of transitions.keys()) if (!visible.has(node)) discard(node)
  }
  function playing(node: HTMLElement, viewport?: number) {
    return transitions.has(node) && (viewport == null || samples.get(node)?.viewport === viewport)
  }
  return { read, reset, stop, discard, retain, playing }
}
