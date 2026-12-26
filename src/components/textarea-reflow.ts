import { useLayoutEffect, useRef, type RefObject } from 'react'
import { createTextReflow } from '../lib/text-reflow.js'
import { useStaticMotion } from '../lib/theme-motion.js'

// Textareas have no addressable text nodes. Build a clipped copy only during
// width changes, and leave value, selection, focus and scrolling on the field.
function mirror(node: HTMLTextAreaElement, style: CSSStyleDeclaration, paragraphs: string[]) {
  const layer = document.createElement('span')
  layer.className = 'eu-textarea-flow'
  layer.setAttribute('aria-hidden', 'true')
  layer.style.inset = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].join(' ')
  layer.style.borderRadius = style.borderRadius
  const run = document.createElement('span')
  run.style.left = style.paddingLeft
  run.style.top = (parseFloat(style.paddingTop) - node.scrollTop) + 'px'
  for (const prop of ['font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'letter-spacing',
    'word-spacing', 'line-height', 'text-transform', 'text-rendering', 'tab-size', 'white-space', 'word-break',
    'overflow-wrap', 'line-break', 'color']) run.style.setProperty(prop, style.getPropertyValue(prop))
  // Explicit line breaks isolate the effect. Empty lines still occupy 1lh.
  const blocks = paragraphs.map(value => {
    const block = document.createElement('span')
    const text = document.createElement('span')
    text.className = 'eu-reflow-text'
    text.textContent = value
    block.append(text)
    run.append(block)
    return text
  })
  layer.append(run)
  node.parentElement!.append(layer)
  return { layer, run, blocks, value: node.value, top: node.scrollTop }
}

function rows(text: HTMLElement, range: Range) {
  range.selectNodeContents(text)
  return Array.from(range.getClientRects(), line => Math.round(line.width * 10))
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

export function useTextAreaReflow(input: RefObject<HTMLTextAreaElement | null>, value: unknown, composing: RefObject<boolean>) {
  const reduced = useStaticMotion()
  const cancel = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { cancel.current?.() }, [value])
  useLayoutEffect(() => {
    const node = input.current
    if (!node || typeof ResizeObserver === 'undefined') return
    let width = 0
    let fade: Animation | undefined
    let settling: ReturnType<typeof setTimeout> | undefined
    let copy: ReturnType<typeof mirror> | undefined
    let flow: ReturnType<typeof createTextReflow>
    const fades = new Map<HTMLElement, ReturnType<typeof dissolve>>()
    let scrollTop = node.scrollTop
    function clear() {
      clearTimeout(settling)
      fade?.cancel()
      fade = undefined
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
      if (!node.textLength || composing.current || node.disabled || node.wrap === 'off' ||
          node.selectionStart !== node.selectionEnd || document.hidden) return clear()
      const rect = node.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return clear()
      const style = getComputedStyle(node)
      if (style.direction !== 'ltr' || style.writingMode !== 'horizontal-tb' ||
          !['start', 'left'].includes(style.textAlign) || !parseFloat(style.lineHeight)) return clear()
      if (copy && copy.value !== node.value) clear()
      const paragraphs = copy ? [] : node.textLength <= 8192 ? node.value.split('\n', 129) : null
      if (!paragraphs || paragraphs.length > 128) return fadeDocument(node, style.color)
      if (fade) clear()
      if (!node.animate) return
      flow ??= createTextReflow(node, settle)
      copy ??= mirror(node, style, paragraphs)
      const { run, blocks } = copy
      const range = document.createRange()
      const priorTop = scrollTop
      scrollTop = copy.top = node.scrollTop
      run.style.top = (parseFloat(style.paddingTop) - scrollTop) + 'px'
      run.style.width = previous + 'px'
      const before = blocks.map(text => ({ rows: rows(text, range), top: text.parentElement!.offsetTop }))
      run.style.width = width + 'px'
      const local: HTMLElement[] = []
      const updates: (() => void)[] = []
      const reader = flow
      blocks.forEach((text, i) => {
        if (!text.firstChild) return
        const block = text.parentElement!
        const y = block.offsetTop - scrollTop
        // Reuse one outgoing layout throughout a burst. Hold it at its
        // original viewport position even if the new text stays pinned.
        const active = fades.get(text)
        if (active) {
          updates.push(() => { active.old.style.top = (active.origin - y) + 'px' })
          return
        }
        if (y >= node.clientHeight || y + block.offsetHeight <= 0) return
        const changed = changedRows(before[i].rows, rows(text, range))
        if (!changed) return
        // A short caption can span three lines on a narrow screen without
        // causing a long cascade. Bound reads in very wide fields as well.
        const length = text.textContent?.length ?? 0
        if (reader && length <= 256 && (length <= 32 || changed <= 2)) {
          local.push(text)
          return
        }
        updates.push(() => {
          reader?.discard(text)
          fades.set(text, dissolve(text, previous, before[i].top - priorTop, y, () => {
            fades.get(text)?.stop()
            fades.delete(text)
            settle()
          }))
        })
      })
      if (local.length && reader) {
        run.style.width = previous + 'px'
        for (const text of local) reader.read(text, previous)?.()
        run.style.width = width + 'px'
        for (const text of local) {
          const play = reader.read(text, width)
          if (play) updates.push(play)
        }
      }
      for (const update of updates) update()
      settle()
    })
    const start = () => { composing.current = true; clear() }
    const end = () => { composing.current = false }
    const scroll = () => {
      scrollTop = node.scrollTop
      if (copy && copy.top !== scrollTop) clear()
    }
    const events = ['beforeinput', 'input', 'select', 'keydown', 'pointerdown', 'blur']
    const form = node.form
    for (const type of events) node.addEventListener(type, clear)
    node.addEventListener('scroll', scroll)
    node.addEventListener('compositionstart', start)
    node.addEventListener('compositionend', end)
    form?.addEventListener('reset', clear)
    if (!reduced) observer.observe(node)
    cancel.current = clear
    return () => {
      observer.disconnect()
      for (const type of events) node.removeEventListener(type, clear)
      node.removeEventListener('scroll', scroll)
      node.removeEventListener('compositionstart', start)
      node.removeEventListener('compositionend', end)
      form?.removeEventListener('reset', clear)
      clear()
      cancel.current = null
    }
  }, [input, reduced, composing])
}
