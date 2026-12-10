'use client'

import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent } from 'react'
import { useOverlayPosition } from 'react-aria/useOverlayPosition'
import { ScrollArea } from '../components/scroll-area.js'
import { FocusShade } from './focus-shade.js'
import type { FocusSearchProps, SearchFieldSkinProps, SearchItem, SearchSurface } from './types.js'

const Suggestion = memo(function Suggestion({ listId, itemId, title, name, index, active, onPoint, onActivate }: {
  listId: string; itemId: string; title: string; name?: string; index: number; active: boolean
  onPoint: (id: string) => void; onActivate: (index: number, detail: number) => void
}) {
  return <li role="option" id={listId + '-' + itemId} aria-selected={active}
    onPointerMove={event => { if (!event.buttons && event.pointerType === 'mouse') onPoint(itemId) }}
    onClick={event => onActivate(index, event.detail)}>
    <span>{title}</span>{name && <code>{name}</code>}
  </li>
})

export function InlineSearch<T extends SearchItem>({ value, matches, inputRef, resultsRef, className = '', onValueChange,
  label = '搜索', placeholder = '搜索…', clearLabel = '清除搜索', suggestionsLabel = '搜索建议', Field, Surface, reduced }:
  FocusSearchProps<T> & { Field: ComponentType<SearchFieldSkinProps>; Surface: SearchSurface; reduced: boolean }) {
  const ownInput = useRef<HTMLInputElement>(null)
  const input = inputRef ?? ownInput
  const id = useId()
  const field = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [request, setRequest] = useState<'all' | 'query' | null>(null)
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const open = Boolean(request && (request === 'all' || value.trim()) && matches.length && draft === null)
  const [retained, setRetained] = useState<readonly T[]>([])
  const options = open ? matches : retained
  const [resultSide, setResultSide] = useState<'bottom end' | 'top end'>('bottom end')
  const { overlayProps, placement, updatePosition } = useOverlayPosition({
    targetRef: field, overlayRef: layer, scrollRef: list, placement: resultsRef ? resultSide : 'bottom end',
    shouldFlip: !resultsRef,
    offset: 6, containerPadding: 10, isOpen: open,
  })

  useLayoutEffect(() => {
    const anchor = field.current, results = resultsRef?.current
    if (!open || !anchor || !results) return
    const box = anchor.getBoundingClientRect(), region = results.getBoundingClientRect()
    const above = region.bottom <= box.top
    setResultSide(above ? 'top end' : 'bottom end')
    const win = anchor.ownerDocument.defaultView!, view = win.visualViewport
    const top = view?.offsetTop ?? 0, height = view?.height ?? win.innerHeight
    const room = above ? box.top - top : top + height - box.bottom
    // Open towards the results rather than illuminating the preceding page.
    // Near a viewport edge, make room for two touch rows on initial opening;
    // later scrolling leaves the user in control and only limits menu height.
    if (room < Math.min(112, height / 3)) {
      anchor.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      updatePosition()
    }
  }, [open, resultsRef, updatePosition])

  useEffect(() => {
    if (!open) return
    let frame = 0
    // An outer scrollport can move the trigger. Scrolling suggestions never
    // repositions their own panel.
    function scroll() {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; updatePosition() })
    }
    const doc = field.current!.ownerDocument
    function moved(event: Event) { if (!list.current?.contains(event.target as Node)) scroll() }
    doc.addEventListener('scroll', moved, { capture: true, passive: true })
    return () => { doc.removeEventListener('scroll', moved, true); cancelAnimationFrame(frame) }
  }, [open, updatePosition])

  useLayoutEffect(() => {
    if (open) { setRetained(matches); return }
    // The glass and its last rows stay together until the exit has painted.
    const motion = layer.current?.getAnimations() ?? []
    if (!motion.length) { setRetained(previous => previous.length ? [] : previous); return }
    let current = true
    void Promise.allSettled(motion.map(animation => animation.finished)).then(() => {
      if (current) setRetained([])
    })
    return () => { current = false }
  }, [open, matches])

  useEffect(() => {
    if (!focused) return
    function outside(event: PointerEvent) {
      if (!field.current?.contains(event.target as Node)) dismiss()
    }
    const win = field.current!.ownerDocument.defaultView!
    win.document.addEventListener('pointerdown', outside, true)
    win.addEventListener('blur', dismiss)
    return () => {
      win.document.removeEventListener('pointerdown', outside, true)
      win.removeEventListener('blur', dismiss)
    }
  }, [focused])

  useLayoutEffect(() => {
    const menu = list.current
    const option = active && menu?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!open || !menu || !option) return
    const top = option.offsetTop, bottom = top + option.offsetHeight
    if (top < menu.scrollTop) menu.scrollTop = top
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight
  }, [open, active])

  const close = useCallback(() => { setRequest(null); setActive(null) }, [])
  const dismiss = useCallback(() => { close(); setFocused(false) }, [close])
  function change(text: string) {
    if (input.current?.ownerDocument.activeElement === input.current) setFocused(true)
    if (composing.current) { setDraft(text); return }
    setRequest(text.trim() && input.current?.ownerDocument.activeElement === input.current ? 'query' : null)
    setActive(null)
    onValueChange(text)
  }
  const choose = useCallback((item: T) => {
    input.current?.focus({ preventScroll: true })
    dismiss()
    onValueChange(item.title, item)
  }, [input, dismiss, onValueChange])
  const activate = useCallback((index: number, detail: number) => {
    if (!detail || !press.current?.moved) choose(options[index])
    press.current = null
  }, [options, choose])
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== input.current) return
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      // Let the OS process candidate keys. React Aria's search-field Escape
      // shortcut lives below this capture listener.
      if (event.key === 'Escape') event.stopPropagation()
      return
    }
    if (event.key === 'Escape') {
      // Escape dismisses suggestions. Keep free text, accepted results and the
      // caret intact, including when the underlying search field is closed.
      event.preventDefault()
      event.stopPropagation()
      dismiss()
      return
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return
      event.preventDefault()
      const i = open ? matches.findIndex(item => item.id === active) : -1
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = i < 0 ? (step > 0 ? 0 : matches.length - 1) : Math.max(0, Math.min(i + step, matches.length - 1))
      setFocused(true); setRequest('all'); setActive(matches[next].id)
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const item = matches.find(option => option.id === active)
      if (item) choose(item)
      else dismiss()
    } else if (event.key === 'Tab') dismiss()
  }
  const room = overlayProps.style?.maxHeight
  const popup = options.length ? <div ref={layer} className="eu-suite-search-layer"
    style={{ ...overlayProps.style, '--eu-suggestion-room': typeof room === 'number' ? room + 'px' : room, zIndex: 6 } as CSSProperties} data-side={placement ?? 'bottom'}
    data-closed={open ? undefined : ''} aria-hidden={open ? undefined : true} inert={!open}>
    <Surface className="eu-suite-suggestions">
      <ScrollArea className="eu-suite-suggestion-scroll" viewport={<div ref={list} />}
        content={<ul id={id} role="listbox" aria-label={suggestionsLabel}
        onPointerDown={event => { press.current = { x: event.clientX, y: event.clientY, moved: false } }}
        onPointerMove={event => {
          if (press.current && event.buttons && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 6) press.current.moved = true
        }}
        onPointerCancel={() => { press.current = null }}
        onMouseDown={event => { if ((event.target as Element).closest('[role="option"]')) event.preventDefault() }} />}>
        {options.map((item, index) => <Suggestion key={item.id} listId={id} itemId={item.id} title={item.title}
          name={item.name} index={index} active={active === item.id} onPoint={setActive} onActivate={activate} />)}
      </ScrollArea>
    </Surface>
  </div> : null
  return <div ref={field} className={('eu-suite-search-wrap ' + className).trim()} data-search-focused={focused || undefined} onKeyDownCapture={key}
    onFocusCapture={event => {
      if (event.target !== input.current) return
      setFocused(true)
      if (value.trim()) setRequest('query')
    }}
    onClick={event => {
      if (event.target === input.current && !composing.current) { setFocused(true); setRequest('all') }
    }}
    onBlurCapture={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) dismiss()
    }}
    onCompositionStart={event => {
      if (event.target !== input.current) return
      composing.current = true
      setFocused(true)
      setDraft(input.current.value)
      close()
    }}
    onCompositionEnd={event => {
      if (event.target !== input.current) return
      composing.current = false
      setDraft(null)
      change(input.current.value)
    }}>
    <FocusShade active={focused} reduced={reduced} field={field} popup={layer} popupOpen={open} results={resultsRef} onDismiss={dismiss} />
    <Field label={label} placeholder={placeholder} clearLabel={clearLabel} inputRef={input} value={draft ?? value} onChange={change} suggestions={popup}
      inputProps={{ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': open,
        'aria-controls': open ? id : undefined, 'aria-activedescendant': open && active ? id + '-' + active : undefined,
        autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false }} />
  </div>
}
