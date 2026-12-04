import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import { useOverlayPosition } from 'react-aria'
import { ScrollArea } from '../../src/components/scroll-area.js'
import { ShellSearch, ShellSurface } from '../shell/skin.js'
import type { ShowcaseItem } from './types.js'

interface GallerySearchProps {
  value: string
  matches: ShowcaseItem[]
  input: RefObject<HTMLInputElement | null>
  onChange: (value: string, item?: ShowcaseItem) => void
}

export function GallerySearch({ value, matches, input, onChange }: GallerySearchProps) {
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
  const [retained, setRetained] = useState<ShowcaseItem[]>([])
  const options = open ? matches : retained
  const { overlayProps, placement, updatePosition } = useOverlayPosition({
    targetRef: field, overlayRef: layer, scrollRef: list, placement: 'bottom end',
    offset: 6, containerPadding: 10, isOpen: open,
  })

  useEffect(() => {
    if (!open) return
    let frame = 0
    // The gallery itself scrolls while its field stays focused. Listen only
    // to the root scrollport so a wheel or touch inside the list stays local.
    function scroll() {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; updatePosition() })
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => { window.removeEventListener('scroll', scroll); cancelAnimationFrame(frame) }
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
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [focused])

  useLayoutEffect(() => {
    const menu = list.current
    const option = active && menu?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!open || !menu || !option) return
    const top = option.offsetTop, bottom = top + option.offsetHeight
    if (top < menu.scrollTop) menu.scrollTop = top
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight
  }, [open, active])

  function close() { setRequest(null); setActive(null) }
  function dismiss() { close(); setFocused(false) }
  function change(text: string) {
    if (document.activeElement === input.current) setFocused(true)
    if (composing.current) { setDraft(text); return }
    setRequest(text.trim() && document.activeElement === input.current ? 'query' : null)
    setActive(null)
    onChange(text)
  }
  function choose(item: ShowcaseItem) {
    input.current?.focus({ preventScroll: true })
    dismiss()
    onChange(item.title, item)
  }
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
    <ShellSurface className="eu-suite-suggestions" data-eu-glass-host="surface">
      <ScrollArea className="eu-suite-suggestion-scroll" viewport={<div ref={list} />}
        content={<ul id={id} role="listbox" aria-label="组件搜索建议"
        onPointerDown={event => { press.current = { x: event.clientX, y: event.clientY, moved: false } }}
        onPointerMove={event => {
          if (press.current && event.buttons && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 6) press.current.moved = true
        }}
        onPointerCancel={() => { press.current = null }}
        onMouseDown={event => { if ((event.target as Element).closest('[role="option"]')) event.preventDefault() }} />}>
        {options.map(item => <li key={item.id} role="option" id={id + '-' + item.id} aria-selected={active === item.id}
          onPointerMove={event => { if (!event.buttons && event.pointerType === 'mouse') setActive(item.id) }}
          onClick={event => {
            if (!event.detail || !press.current?.moved) choose(item)
            press.current = null
          }}>
          <span>{item.title}</span><code>{item.name}</code>
        </li>)}
      </ScrollArea>
    </ShellSurface>
  </div> : null
  return <div ref={field} className="eu-suite-search-wrap" data-search-focused={focused || undefined} onKeyDownCapture={key}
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
    <ShellSearch inputRef={input} value={draft ?? value} onChange={change} suggestions={popup}
      inputProps={{ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': open,
        'aria-controls': open ? id : undefined, 'aria-activedescendant': open && active ? id + '-' + active : undefined,
        autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false }} />
  </div>
}
