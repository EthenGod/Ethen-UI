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
  const cancel = useRef<(() => void) | null>(null)
  useLayoutEffect(() => { cancel.current?.() }, [value])
  useLayoutEffect(() => {
    const node = input.current
    if (!node || reduced || typeof ResizeObserver === 'undefined') return
    let width = 0
    let composing = false
    let copy: ReturnType<typeof mirror> | undefined
    let flow: ReturnType<typeof createTextReflow>
    function clear() {
      if (!copy) return
      flow?.reset()
      copy.layer.remove()
      copy = undefined
    }
    const observer = new ResizeObserver(([entry]) => {
      const previous = width
      width = entry.contentRect.width
      if (!width || !previous) return clear()
      if (width === previous) return
      // Bound the per-grapheme work. Never obscure composition or selection.
      if (!node.value || node.value.length > 384 || composing || node.disabled || node.wrap === 'off' ||
          node.selectionStart !== node.selectionEnd || document.hidden) return clear()
      const rect = node.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return clear()
      const style = getComputedStyle(node)
      if (style.direction !== 'ltr' || style.writingMode !== 'horizontal-tb' ||
          !['start', 'left'].includes(style.textAlign) || !parseFloat(style.lineHeight)) return clear()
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
    const start = () => { composing = true; clear() }
    const end = () => { composing = false }
    const events = ['beforeinput', 'input', 'select', 'keydown', 'pointerdown', 'blur', 'scroll']
    const form = node.form
    for (const type of events) node.addEventListener(type, clear)
    node.addEventListener('compositionstart', start)
    node.addEventListener('compositionend', end)
    form?.addEventListener('reset', clear)
    observer.observe(node)
    cancel.current = clear
    return () => {
      observer.disconnect()
      for (const type of events) node.removeEventListener(type, clear)
      node.removeEventListener('compositionstart', start)
      node.removeEventListener('compositionend', end)
      form?.removeEventListener('reset', clear)
      clear()
      cancel.current = null
    }
  }, [input, reduced])
}
