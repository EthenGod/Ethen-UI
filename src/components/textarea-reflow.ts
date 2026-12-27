import { useLayoutEffect, type RefObject } from 'react'
import { createTextReflow, textRows } from '../lib/text-reflow.js'
import { useStaticMotion } from '../lib/theme-motion.js'

// Textareas have no addressable text nodes. Build a clipped copy only during
// width changes, and leave value, selection, focus and scrolling on the field.
function mirror(node: HTMLTextAreaElement, style: CSSStyleDeclaration, paragraphs: string[], value: string) {
  const layer = document.createElement('span')
  layer.className = 'eu-textarea-flow'
  layer.setAttribute('aria-hidden', 'true')
  layer.style.inset = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].join(' ')
  layer.style.borderRadius = style.borderRadius
  const run = document.createElement('span')
  for (const prop of ['font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'letter-spacing',
    'word-spacing', 'line-height', 'text-transform', 'text-rendering', 'tab-size', 'white-space', 'word-break',
    'overflow-wrap', 'line-break', 'color']) run.style.setProperty(prop, style.getPropertyValue(prop))
  // Explicit line breaks isolate the effect. Empty lines still occupy 1lh.
  function caption(value: string) {
    const block = document.createElement('span')
    const text = document.createElement('span')
    text.className = 'eu-reflow-text'
    text.textContent = value
    block.append(text)
    return text
  }
  // Keep runs of offscreen paragraphs as native pre-wrapped text. Each
  // trailing line break ends exactly one block, including an empty line.
  const blocks: HTMLElement[] = []
  // Fractional line heights can accumulate rounding differences between
  // separate blocks and a multi-line span. Keep their original boundaries.
  const batch = paragraphs.length > 24 && style.whiteSpace === 'pre-wrap' &&
    Number.isInteger(parseFloat(style.lineHeight)) ? 8 : 1
  const groups = batch > 1 ? new Map<HTMLElement, string[]>() : null
  for (let i = 0; i < paragraphs.length; i += batch) {
    const group = groups && paragraphs.slice(i, i + batch)
    const text = caption(group ? group.join('\n') + '\n' : paragraphs[i])
    if (group) groups?.set(text, group)
    blocks.push(text)
    run.append(text.parentElement!)
  }
  function expand(start: number, bottom: number) {
    if (!groups?.size) return
    // Read the whole visible interval before making any DOM changes.
    let end = start
    while (end < blocks.length && blocks[end].parentElement!.offsetTop < bottom) end++
    for (let i = end - 1; i >= start; i--) {
      const text = blocks[i]
      const group = groups.get(text)
      if (!group) continue
      const lines = group.map(caption)
      text.parentElement!.replaceWith(...lines.map(line => line.parentElement!))
      groups.delete(text)
      blocks.splice(i, 1, ...lines)
    }
  }
  layer.append(run)
  node.parentElement!.append(layer)
  return { layer, run, blocks, expand, value, top: 0, range: node.ownerDocument.createRange() }
}

// Explicit paragraphs are consecutive blocks. Find the first one touching
// the viewport without querying every offscreen line of a long note.
function firstVisible(blocks: HTMLElement[], top: number) {
  if (top <= 0) return 0
  let lo = 0, hi = blocks.length
  while (lo < hi) {
    const index = (lo + hi) >>> 1
    const block = blocks[index].parentElement!
    if (block.offsetTop + block.offsetHeight <= top) lo = index + 1
    else hi = index
  }
  return lo
}

// A wrap between two adjacent lines can keep its local reading motion.
// If another line beyond that pair changes, the edit cascades down the
// paragraph. Compare the actual fragments, not total length or overflow.
function changedRows(before: number[], after: number[]) {
  let first = 0
  while (first < before.length && before[first] === after[first]) first++
  let end = Math.max(before.length, after.length)
  while (end > first && before[end - 1] === after[end - 1]) end--
  return end - first
}

function dissolve(text: HTMLElement, width: number, origin: number, top: number, done: () => void) {
  const old = document.createElement('span')
  old.className = 'eu-reflow-previous'
  old.textContent = text.textContent
  old.style.width = width + 'px'
  old.style.top = (origin - top) + 'px'
  const block = text.parentElement!
  block.style.overflow = 'clip'
  block.append(old)
  const timing = { duration: 140, easing: 'ease-in-out' }
  const outgoing = old.animate({ opacity: [1, 0] }, { ...timing, fill: 'forwards' })
  const incoming = text.animate({ opacity: [0, 1] }, timing)
  incoming.id = 'eu-textarea-wrap'
  incoming.onfinish = incoming.oncancel = done
  function stop() {
    incoming.onfinish = incoming.oncancel = null
    incoming.cancel()
    outgoing.cancel()
    block.style.removeProperty('overflow')
    old.remove()
  }
  return { old, origin, stop }
}

export function useTextAreaReflow(
  input: RefObject<HTMLTextAreaElement | null>, value: unknown, composing: RefObject<boolean>,
  cancel: RefObject<(() => void) | null>,
) {
  const reduced = useStaticMotion()
  useLayoutEffect(() => { cancel.current?.() }, [value, cancel])
  useLayoutEffect(() => {
    const node = input.current
    if (!node || reduced || typeof ResizeObserver === 'undefined') return
    let width = 0
    let fade: Animation | undefined
    let dense: string | undefined
    let settling: ReturnType<typeof setTimeout> | undefined
    let copy: ReturnType<typeof mirror> | undefined
    let flow: ReturnType<typeof createTextReflow>
    const fades = new Map<HTMLElement, ReturnType<typeof dissolve>>()
    let scrollTop = node.scrollTop
    function clear() {
      clearTimeout(settling)
      fade?.cancel()
      fade = undefined
      dense = undefined
      if (!copy) return
      for (const fade of fades.values()) fade.stop()
      fades.clear()
      flow?.reset()
      copy.layer.remove()
      copy = undefined
    }
    function settle() {
      if (!fades.size && !copy?.blocks.some(text => flow?.playing(text))) clear()
    }
    // Cap the DOM and layout cost for exceptionally large pasted documents.
    function fadeDocument(field: HTMLTextAreaElement, ink: string) {
      if (copy) clear()
      if (!fade) {
        if (!field.animate || !CSS.supports('color', 'color-mix(in srgb, black 86%, transparent)')) return
        fade = field.animate({ color: [ink, 'color-mix(in srgb, ' + ink + ' 86%, transparent)'] },
          { duration: 105, fill: 'forwards', easing: 'ease-out' })
        fade.id = 'eu-textarea-wrap'
        fade.oncancel = event => { if (event.target === fade) clear() }
        fade.onfinish = event => { if (fade && event.target === fade && fade.playbackRate < 0) clear() }
      } else if (fade.playbackRate < 0) fade.reverse()
      clearTimeout(settling)
      settling = setTimeout(() => fade?.reverse(), 125)
    }
    const observer = new ResizeObserver(([entry]) => {
      const previous = width
      width = entry.contentRect.width
      if (!width || !previous) return clear()
      if (width === previous) return
      // Bound the per-grapheme work. Never obscure composition or selection.
      const length = node.textLength
      if (!length || composing.current || node.matches(':disabled') || node.wrap === 'off' ||
          node.selectionStart !== node.selectionEnd || document.hidden) return clear()
      const rect = node.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return clear()
      const style = getComputedStyle(node)
      if (style.direction !== 'ltr' || style.writingMode !== 'horizontal-tb' ||
          !['start', 'left'].includes(style.textAlign) || !parseFloat(style.lineHeight)) return clear()
      if (length > 8192) return fadeDocument(node, style.color)
      const value = node.value
      if (copy && copy.value !== value) clear()
      if (!node.animate) return
      const priorTop = scrollTop
      scrollTop = node.scrollTop
      const height = node.clientHeight
      const padding = parseFloat(style.paddingTop)
      if (!copy) {
        // A single fade covers a resize burst. Reuse the paragraph-limit
        // decision only while that same (size-bounded) value is displayed.
        if (fade && dense === value) return fadeDocument(node, style.color)
        const paragraphs = value.split('\n', 129)
        if (paragraphs.length > 128) {
          fadeDocument(node, style.color)
          if (fade) dense = value
          return
        }
        if (fade) clear()
        copy = mirror(node, style, paragraphs, value)
      }
      const { run, blocks, range } = copy
      copy.top = scrollTop
      run.style.top = (padding - scrollTop) + 'px'
      run.style.width = width + 'px'
      // A single block starts at the top of the mirror at every width.
      // During a long paragraph's crossfade only the scroll anchor moves.
      const single = blocks.length === 1 && fades.get(blocks[0])
      if (single) {
        single.old.style.top = (single.origin + scrollTop) + 'px'
        return
      }
      const updates: (() => void)[] = []
      // Reuse one outgoing layout throughout a burst. Active fades only
      // need their new position, including those moving out of view.
      for (const [text, active] of fades) {
        const y = text.parentElement!.offsetTop - scrollTop
        updates.push(() => { active.old.style.top = (active.origin - y) + 'px' })
      }
      // Decide visibility at the destination. Only these paragraphs need
      // the old layout, even when narrowing a note pinned at the bottom.
      const activeRows = new Set<HTMLElement>()
      const visible = []
      // Paragraph offsets start below the field's padding. Keep the top
      // sliver in the animation even when its baseline has scrolled away.
      const top = scrollTop - padding
      let first = fades.size === blocks.length ? blocks.length : firstVisible(blocks, top)
      const blockCount = blocks.length
      copy.expand(first, top + height)
      if (blocks.length !== blockCount) first = firstVisible(blocks, top)
      for (let i = first; i < blocks.length; i++) {
        const text = blocks[i]
        const y = text.parentElement!.offsetTop - scrollTop
        if (y + padding >= height) break
        if (!text.firstChild || fades.has(text)) continue
        activeRows.add(text)
        const after = textRows(text, range)
        // A short caption in flight has the previous local layout. A
        // paragraph returning from outside the viewport may have missed
        // a resize, so only reuse the matching width.
        const size = text.textContent?.length ?? 0
        if (size <= 32 && flow?.playing(text, previous)) {
          const play = flow.read(text, width, after)
          if (play) updates.push(play)
        } else visible.push({ text, y, after, size })
      }
      const local = []
      // Short captions only move within their own lines. To read the old
      // wrap, resize just those captions. A dissolve also needs the old
      // vertical position, so keep the full layout for longer paragraphs.
      const captions = visible.length > 0 && visible.length < blocks.length && visible.every(item => item.size <= 32)
      if (captions) flow ??= createTextReflow(node, settle)
      const isolated = captions && flow
      if (isolated) {
        for (const { text } of visible) text.style.width = previous + 'px'
      } else if (visible.length) run.style.width = previous + 'px'
      for (const { text, y, after, size } of visible) {
        const before = textRows(text, range)
        const changed = changedRows(before, after)
        if (!changed) continue
        // A short caption can span three lines on a narrow screen without
        // causing a long cascade. Bound reads in very wide fields as well.
        if (size <= 256 && (size <= 32 || changed <= 2)) {
          flow ??= createTextReflow(node, settle)
          if (flow) {
            local.push({ text, before, after })
            continue
          }
        }
        const origin = text.parentElement!.offsetTop - priorTop
        updates.push(() => {
          flow?.discard(text)
          fades.set(text, dissolve(text, previous, origin, y, () => {
            fades.get(text)?.stop()
            fades.delete(text)
            settle()
          }))
        })
      }
      for (const { text, before } of local) flow?.read(text, previous, before)?.()
      if (isolated) {
        for (const { text } of visible) text.style.removeProperty('width')
      } else if (visible.length) run.style.width = width + 'px'
      for (const { text, after } of local) {
        const play = flow?.read(text, width, after)
        if (play) updates.push(play)
      }
      // A hidden paragraph may return on a height-only change. Its old
      // fragments and highlight ranges no longer match the new line breaks.
      flow?.retain(activeRows)
      for (const update of updates) update()
      settle()
    })
    const scroll = () => {
      scrollTop = node.scrollTop
      if (copy && copy.top !== scrollTop) clear()
    }
    const events = ['beforeinput', 'input', 'select', 'keydown', 'pointerdown', 'blur']
    for (const type of events) node.addEventListener(type, clear)
    node.addEventListener('scroll', scroll)
    observer.observe(node)
    cancel.current = clear
    return () => {
      observer.disconnect()
      for (const type of events) node.removeEventListener(type, clear)
      node.removeEventListener('scroll', scroll)
      clear()
      cancel.current = null
    }
  }, [input, reduced, composing, cancel])
}
