'use client'

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { useSpotlightPresence } from './spotlight-presence.js'
import { useSearchChoice, withSelection } from './choice.js'
import { ScrollArea } from '../components/scroll-area.js'
import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'
import type { SearchItem, SearchSurface, SpotlightSearchProps } from './types.js'

export interface SearchActionProps {
  children: ReactNode
  className: string
  'aria-label': string
  'aria-expanded'?: boolean
  'aria-controls'?: string
  'aria-haspopup'?: 'dialog'
  onPress: () => void
}

function includesText(item: SearchItem, query: string) {
  return [item.title, item.name, item.description, ...(item.keywords ?? [])]
    .some(text => text?.toLocaleLowerCase().includes(query))
}

function highlight(text: string, query: string) {
  const start = query && text.toLocaleLowerCase().indexOf(query)
  if (typeof start !== 'number' || start < 0) return text
  return <>{text.slice(0, start)}<mark>{text.slice(start, start + query.length)}</mark>{text.slice(start + query.length)}</>
}

const SpotlightOption = memo(function SpotlightOption({ title, description, icon, index, id, itemId, term, selected, onPoint, onActivate }: {
  title: string; description?: string; icon?: ReactNode; index: number; id: string; itemId: string; term: string; selected: boolean
  onPoint: (id: string, index: number) => void
  onActivate: (index: number, event: MouseEvent<HTMLLIElement>) => void
}) {
  return <li id={id} role="option" aria-selected={selected}
    onMouseDown={event => event.preventDefault()}
    onPointerMove={event => {
      if (event.pointerType === 'mouse' && !event.buttons && (event.movementX || event.movementY)) onPoint(itemId, index)
    }}
    onClick={event => onActivate(index, event)}>
    <span className="eu-spot-item-icon" aria-hidden="true">{icon ?? <Search data-eu-icon-action="focus" size={18} aria-hidden="true" />}</span>
    <div><strong>{highlight(title, term)}</strong>{description && <p>{highlight(description, term)}</p>}</div>
  </li>
})

export function Spotlight<T extends SearchItem>(props: SpotlightSearchProps<T> & {
  Surface: SearchSurface; Action: ComponentType<SearchActionProps>; reduced: boolean
}) {
  const { items, onSelect, match = includesText, label = '全局搜索',
    placeholder = '搜索…', defaultOpen = false, shortcuts = true, className, Surface, Action, reduced } = props
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLTextAreaElement>(null)
  const mirror = useRef<HTMLSpanElement>(null), initiallyOpen = useRef(defaultOpen)
  const panel = useRef<HTMLDivElement>(null), viewport = useRef<HTMLDivElement>(null), rows = useRef<HTMLUListElement>(null)
  const selection = useRef<T | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const composing = useRef(false)
  const press = useRef<{ id: number; type: string; target: Element; x: number; y: number; moved: boolean; released: boolean } | null>(null)
  const size = useRef<Animation | null>(null), fade = useRef<Animation | null>(null)
  const before = useRef<{ height: number; opacity: number } | null>(null)
  const [showing, setShowing] = useState(false), [query, setQuery] = useState('')
  const [draft, setDraft] = useState<string | null>(null)
  const term = query.trim().toLocaleLowerCase()
  // A fresh render from the caller can replace entries in the same array.
  const found = useMemo(() => term ? items.filter(item => match(item, term)) : items, [props, items, match, term])
  const { active, select, move } = useSearchChoice(found, viewport, showing, true)
  const optionId = useCallback((index: number) => id + '-option-' + index, [id])

  function stopMotion() {
    size.current?.cancel(); fade.current?.cancel()
    size.current = null; fade.current = null
  }
  function change(text: string) {
    if (text === query || dialog.current?.dataset.presence === 'exiting') return
    const box = panel.current!, list = rows.current!
    before.current = reduced || !box.animate || !list.animate ? null : {
      height: box.getBoundingClientRect().height, opacity: fade.current ? Number(getComputedStyle(list).opacity) : .75,
    }
    stopMotion()
    setQuery(text); select(undefined)
  }
  useLayoutEffect(() => {
    const from = before.current
    before.current = null
    if (!showing || !from || reduced) return
    const box = panel.current!, list = rows.current!, to = box.getBoundingClientRect().height
    if (Math.abs(from.height - to) > 1) {
      const tween = box.animate([{ height: from.height + 'px' }, { height: to + 'px' }],
        { duration: 220, easing: 'cubic-bezier(.2,.8,.25,1)' })
      size.current = tween
      tween.onfinish = () => { if (size.current === tween) size.current = null }
    }
    const tween = list.animate([{ opacity: from.opacity }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
    fade.current = tween
    tween.onfinish = () => { if (fade.current === tween) fade.current = null }
  }, [found, showing, reduced, query])
  useEffect(() => {
    if (reduced) stopMotion()
    return stopMotion
  }, [reduced])

  const presence = useSpotlightPresence(dialog, reduced, () => {
    dialog.current?.close()
    closed()
  })
  function open() {
    const box = dialog.current!
    const first = !box.open
    if (first) {
      const current = box.ownerDocument.activeElement
      const trigger = box.previousElementSibling
      opener.current = current instanceof HTMLElement && current !== box.ownerDocument.body ? current :
        trigger instanceof HTMLElement ? trigger : null
      before.current = null; composing.current = false; press.current = null
      box.style.removeProperty('--eu-spot-lines')
      delete box.dataset.multiline
      setQuery(''); setDraft(null); select(undefined)
      box.style.setProperty('--eu-spot-strength', '0')
      box.showModal()
      setShowing(true)
    }
    if (first || box.dataset.presence === 'exiting') {
      selection.current = null
      presence.move(true, first)
    }
    input.current?.focus({ preventScroll: true })
  }
  function closed() {
    const box = dialog.current
    if (!box || box.open) return
    presence.cancel()
    delete box.dataset.presence
    stopMotion(); before.current = null; press.current = null; composing.current = false
    setShowing(false)
    const element = opener.current
    opener.current = null
    if (element?.isConnected && (element.ownerDocument.activeElement === element.ownerDocument.body ||
        box.contains(element.ownerDocument.activeElement))) element.focus({ preventScroll: true })
    const item = selection.current
    selection.current = null
    if (item) onSelect(item)
  }
  function dismiss(item: T | null) {
    const box = dialog.current
    if (!box?.open || box.dataset.presence === 'exiting') return
    selection.current = item
    presence.move(false)
  }
  function close() { dismiss(null) }
  function choose(item: T) { dismiss(item) }

  useEffect(() => {
    if (!initiallyOpen.current) return
    const frame = requestAnimationFrame(open)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (!shortcuts) return
    const doc = dialog.current!.ownerDocument
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 || event.altKey) return
      if (event.key !== '/' && !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.shiftKey)) return
      if (event.key === '/' && (event.ctrlKey || event.metaKey)) return
      // During exit the native modal still owns focus. The command shortcut
      // can reverse that same visible window before it leaves the top layer.
      if (dialog.current?.dataset.presence === 'exiting' && event.key !== '/') {
        event.preventDefault(); open(); return
      }
      const editing = event.composedPath().some(el => el instanceof HTMLElement &&
        (el.isContentEditable || el.matches('input,textarea,select,[role="textbox"],[role="combobox"]')))
      if (editing || [...doc.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"]')].some(el => el.getClientRects().length)) return
      event.preventDefault(); open()
    }
    doc.addEventListener('keydown', shortcut)
    return () => doc.removeEventListener('keydown', shortcut)
  }, [shortcuts])

  useLayoutEffect(() => {
    if (!showing) return
    const box = dialog.current!, win = box.ownerDocument.defaultView!, view = win.visualViewport
    function cancelPress() { press.current = null }
    function cancelPointer(event: PointerEvent) {
      if (press.current?.id === event.pointerId) cancelPress()
    }
    function releasePointer(event: PointerEvent) {
      const start = press.current
      if (start?.id !== event.pointerId) return
      start.released = true
      start.moved ||= Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 6
    }
    function leave(event: PointerEvent) {
      if (pointerLeftViewport(event, win)) cancelPointer(event)
    }
    function movement(event: PointerEvent) {
      const start = press.current
      if (!start || start.id !== event.pointerId) return
      if (pointerPressInterrupted(event, win)) {
        cancelPress()
      } else if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 6) {
        start.moved = true
      }
    }
    win.addEventListener('blur', cancelPress)
    win.addEventListener('pointerout', leave, true)
    win.addEventListener('pointermove', movement, true)
    win.addEventListener('pointerup', releasePointer, true)
    win.addEventListener('pointercancel', cancelPointer, true)
    function fit() {
      const h = view?.height ?? win.innerHeight, width = view?.width ?? win.innerWidth
      const top = width <= 760 ? (h < 620 ? 16 : 72) : Math.min(144, Math.max(80, h * .12))
      box.style.setProperty('--eu-spot-top', (view?.offsetTop ?? 0) + top + 'px')
      box.style.setProperty('--eu-spot-space', Math.max(100, h - top - 24) + 'px')
      box.style.setProperty('--eu-spot-width', Math.min(680, width - (width <= 760 ? 24 : 32)) + 'px')
      box.style.setProperty('--eu-spot-center', (view?.offsetLeft ?? 0) + width / 2 + 'px')
      size.current?.cancel(); size.current = null
    }
    fit()
    win.addEventListener('resize', fit); view?.addEventListener('resize', fit); view?.addEventListener('scroll', fit)
    return () => {
      win.removeEventListener('blur', cancelPress)
      win.removeEventListener('pointerout', leave, true)
      win.removeEventListener('pointermove', movement, true)
      win.removeEventListener('pointerup', releasePointer, true)
      win.removeEventListener('pointercancel', cancelPointer, true)
      win.removeEventListener('resize', fit); view?.removeEventListener('resize', fit); view?.removeEventListener('scroll', fit)
    }
  }, [showing])

  useLayoutEffect(() => {
    if (!showing) return
    const measure = mirror.current!, box = dialog.current!
    // The mirror shares the textarea's actual text width, wrapping and font.
    // Only its size is observed; the animated bar cannot feed back into it.
    function update() {
      const lineHeight = parseFloat(getComputedStyle(measure).lineHeight)
      const lines = Math.max(1, Math.round(measure.offsetHeight / lineHeight))
      box.style.setProperty('--eu-spot-lines', String(lines))
      box.toggleAttribute('data-multiline', lines > 1)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [showing])

  function key(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (dialog.current?.dataset.presence === 'exiting') return
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (active >= 0) choose(found[active])
    } else if (found.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      const down = event.key === 'ArrowDown'
      const next = active < 0 ? (down ? 0 : found.length - 1) : (active + (down ? 1 : -1) + found.length) % found.length
      move(next)
    }
  }

  function isPointerClick(event: MouseEvent<Element>) {
    const from = press.current
    if (!from) return false
    const native = event.nativeEvent
    // WebKit can emit a compatible mouse click after the real touch pointerup.
    // Its click ID and adjusted coordinates need not match the touch event.
    const compatibleTouch = from.type === 'touch' && 'pointerType' in native && native.pointerType === 'mouse'
    if ('pointerId' in native && from.id !== native.pointerId && !compatibleTouch) return false
    press.current = null
    return from.released && from.target === event.currentTarget && !from.moved &&
      (compatibleTouch || Math.hypot(event.clientX - from.x, event.clientY - from.y) < 6)
  }

  // Keyboard/pointer movement changes two selected rows, not their labels,
  // icons, or handlers. Keep the callback current only after each commit.
  const activate = useRef<(index: number, event: MouseEvent<HTMLLIElement>) => void>(() => {})
  useLayoutEffect(() => {
    activate.current = (index, event) => {
      if (!event.detail || isPointerClick(event)) choose(found[index])
    }
  })
  const activateRow = useCallback((index: number, event: MouseEvent<HTMLLIElement>) => activate.current(index, event), [])
  // Refresh labels on every parent render, even if the caller reuses the array.
  const options = useMemo(() => found.map((item, index) => <SpotlightOption key={item.id} title={item.title} description={item.description}
    icon={item.icon} index={index} id={optionId(index)} itemId={item.id} term={term} selected={false} onPoint={select} onActivate={activateRow} />),
    [props, found, optionId, term, select, activateRow])

  return <><Action className={['eu-spot-trigger', className].filter(Boolean).join(' ')} onPress={open}
    aria-label={label} aria-haspopup="dialog" aria-controls={id} aria-expanded={showing}>
    <Search size={16} data-eu-icon-action="focus" aria-hidden="true" />{label}
  </Action>
  <dialog ref={dialog} id={id} className="eu-spot-dialog" aria-label={label} data-reduced={reduced || undefined}
    onCancel={event => { event.preventDefault(); if (!composing.current) close() }} onClose={closed}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      const from = press.current
      if (from && !from.released && from.id !== event.pointerId) return
      const target = event.target === event.currentTarget ? event.currentTarget :
        event.target instanceof Element ? event.target.closest('[role="option"]') : null
      press.current = target ? { id: event.pointerId, type: event.pointerType, target, x: event.clientX, y: event.clientY, moved: false, released: false } : null
    }}
    onClick={event => { if (event.currentTarget === event.target && isPointerClick(event)) close() }}
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing && !composing.current && event.nativeEvent.keyCode !== 229) {
        event.preventDefault(); event.stopPropagation(); close()
      }
    }}>
    <Surface className="eu-spot-bar">
      <Search data-eu-icon-action="focus" className="eu-spot-icon" size={24} aria-hidden="true" />
      <div className="eu-spot-field">
        <span ref={mirror} className="eu-spot-measure" aria-hidden="true">{draft ?? query}{'\u200b'}</span>
        <textarea ref={input} rows={1} enterKeyHint="search" value={draft ?? query} placeholder={placeholder}
          aria-label={label} aria-controls={id + '-results'} aria-autocomplete="list"
          aria-activedescendant={showing && active >= 0 ? optionId(active) : undefined}
          autoComplete="off" spellCheck={false} autoCapitalize="none" autoCorrect="off"
          onKeyDown={key} onChange={event => composing.current ? setDraft(event.currentTarget.value) : change(event.currentTarget.value)}
          onCompositionStart={event => { composing.current = true; setDraft(event.currentTarget.value) }}
          onCompositionEnd={event => { composing.current = false; setDraft(null); change(event.currentTarget.value) }} />
      </div>
      {(draft ?? query) && <Action className="eu-spot-action" aria-label="清空搜索" onPress={() => {
        composing.current = false; setDraft(null); change(''); input.current?.focus({ preventScroll: true })
      }}><X data-eu-icon-action="dismiss" size={16} aria-hidden="true" /></Action>}
    </Surface>
    <div ref={panel} className="eu-spot-results">
      <Surface className="eu-spot-panel">
        <ScrollArea className="eu-spot-scroll" viewport={<div ref={viewport} />} resetKey={showing ? query : undefined}
          content={<ul ref={rows} role="listbox" id={id + '-results'} aria-label="搜索结果" />}>
          {withSelection(options, active)}
        </ScrollArea>
        {!found.length && <p className="eu-spot-empty">没有找到相关内容</p>}
      </Surface>
    </div>
    <span className="eu-spot-sr" role="status" aria-live="polite">{showing && (found.length ? '找到 ' + found.length + ' 项结果' : '没有找到相关内容')}</span>
  </dialog></>
}
