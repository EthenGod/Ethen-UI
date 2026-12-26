import { useLayoutEffect, useRef, type RefObject } from 'react'
import { createTextReflow } from '../lib/text-reflow.js'
import { useStaticMotion } from '../lib/theme-motion.js'

// Textareas have no addressable text nodes. Build a clipped copy only during
// width changes, and leave value, selection, focus and scrolling on the field.
function mirror(node: HTMLTextAreaElement, style: CSSStyleDeclaration) {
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
  const text = document.createElement('span')
  text.className = 'eu-reflow-text'
  text.textContent = node.value
  run.append(text)
  layer.append(run)
  node.parentElement!.append(layer)
  return { layer, text }
}

export function useTextAreaReflow(input: RefObject<HTMLTextAreaElement | null>, value: unknown) {
  const reduced = useStaticMotion()
  const composing = useRef(false)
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
    function clear() {
      clearTimeout(settling)
      fade?.cancel()
      fade = undefined
      if (!copy) return
      flow?.reset()
      copy.layer.remove()
      copy = undefined
    }
    // Long paragraphs stay in the native scrollport. Ease the ink as a
    // single unit, reversing the same animation if the drag changes again.
    function wrapParagraph(field: HTMLTextAreaElement, ink: string) {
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
      if (node.textLength > 64 || node.scrollHeight > node.clientHeight + 1) {
        wrapParagraph(node, style.color)
        return
      }
      if (fade) clear()
      flow ??= createTextReflow(node, clear)
      if (!flow) return
      if (copy && copy.text.textContent !== node.value) clear()
      if (!copy) {
        copy = mirror(node, style)
        const { text } = copy
        // A single line rarely wraps on every pointer move. Compare the line
        // fragments first, before measuring individual graphemes.
        const range = document.createRange()
        range.selectNodeContents(text.firstChild!)
        const lines = () => Array.from(range.getClientRects(), r => r.width).join(',')
        text.style.width = width + 'px'
        const shape = lines()
        text.style.width = previous + 'px'
        if (shape === lines()) return clear()
        flow.read(text, previous)?.()
      }
      const { text } = copy
      text.style.width = width + 'px'
      flow.read(text, width)?.()
      if (!flow.playing(text)) clear()
    })
    const start = () => { composing.current = true; clear() }
    const end = () => { composing.current = false }
    const scroll = () => { if (copy) clear() }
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
  }, [input, reduced])
  return composing
}
