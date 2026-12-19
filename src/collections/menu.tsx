'use client'

import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Menu, MenuItem, MenuTrigger } from 'react-aria-components/Menu'
import { CollectionPopup } from './popup.js'

export interface ActionItem {
  id: string
  label: string
  icon?: ReactNode
  isDisabled?: boolean
  destructive?: boolean
}

interface Actions {
  label: string
  items: readonly ActionItem[]
  onAction: (id: string) => void
}

export interface ActionMenuProps extends Actions {
  /** A Button or GlassButton in the same theme. */
  trigger: ReactElement
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

function Commands({ label, items, onAction, close, exiting }: Actions & { close?: () => void; exiting: boolean }) {
  // The action may immediately change its own label. Keep the outgoing command
  // visible until the popup closes, without delaying the action itself.
  const menu = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const list = menu.current
    if (!list) return
    // React Aria dispatches mouse actions to the release target. The originating
    // item alone owns data-pressed, so track the mouse landing separately.
    let held: HTMLElement | null = null
    const release = () => {
      held?.removeAttribute('data-held')
      held = null
    }
    function track(event: PointerEvent) {
      // Touch scrolling cancels contact. Only the mouse selects across rows.
      if (!event.isPrimary || (event.pointerType !== 'mouse' && event.type !== 'pointerdown')) return
      const row = event.target instanceof Element ? event.target.closest<HTMLElement>('.eu-command') : null
      if (event.buttons !== 1 || !row || row.hasAttribute('data-disabled')) return release()
      if (held === row) return
      release()
      held = row
      row.setAttribute('data-held', '')
    }
    // Pointer exit need not blur the focused item. A later re-entry must
    // not replay the translation from an earlier adjacent focus change.
    function leave(event: PointerEvent) {
      const from = event.target instanceof Element && event.target.closest<HTMLElement>('.eu-command')
      const to = event.relatedTarget instanceof Element && event.relatedTarget.closest('.eu-command')
      if (!from || from === to) return
      if (from === held) release()
      from.removeAttribute('data-follow')
      from.style.removeProperty('--eu-command-from')
      if (!to || !list?.contains(to) || to.hasAttribute('data-disabled')) previous.current = null
    }
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    list.addEventListener('pointerdown', track, options)
    list.addEventListener('pointerover', track, options)
    list.addEventListener('pointermove', track, options)
    list.addEventListener('pointerout', leave, options)
    list.ownerDocument.addEventListener('pointerup', release, options)
    list.ownerDocument.addEventListener('pointercancel', release, options)
    list.ownerDocument.defaultView?.addEventListener('blur', release, { signal: options.signal })
    return () => { controller.abort(); release() }
  }, [])
  const visible = useRef(items)
  useLayoutEffect(() => { if (!exiting) visible.current = items }, [exiting, items])
  const commands = exiting ? visible.current : items
  const hasIcons = commands.some(item => item.icon != null)
  return <Menu ref={menu} aria-label={label} className="eu-commands" autoFocus={close ? 'first' : undefined}
    onClose={close} onAction={key => { close?.(); onAction(String(key)) }}>
    {commands.map(item => <MenuItem key={item.id} id={item.id} textValue={item.label}
      onFocus={event => {
        // Follow adjacent commands only. Home / End can span a scrolled menu.
        if (exiting) return
        const row = event.currentTarget
        if (!(row instanceof HTMLElement)) return
        const prior = previous.current
        const offset = prior?.isConnected ? prior.offsetTop - row.offsetTop : 0
        const follow = offset !== 0 && Math.abs(offset) <= row.offsetHeight
        row.toggleAttribute('data-follow', follow)
        if (follow) row.style.setProperty('--eu-command-from', offset + 'px')
        previous.current = row
      }}
      onPointerMove={event => {
        // A keyboard move can leave the pointer inside the previous item.
        // HoverStart won't fire again until it leaves and re-enters.
        const el = event.currentTarget
        if (!exiting && !item.isDisabled && event.pointerType === 'mouse' && el.ownerDocument.activeElement !== el) {
          el.focus({ preventScroll: true })
        }
      }}
      className="eu-command" isDisabled={item.isDisabled} data-destructive={item.destructive || undefined}>
      <span className="eu-command-content">
        {hasIcons && <span aria-hidden="true">{item.icon}</span>}<span>{item.label}</span>
      </span>
    </MenuItem>)}
  </Menu>
}

export function ActionMenu({ trigger, isOpen, onOpenChange, ...actions }: ActionMenuProps) {
  return <MenuTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
    {trigger}
    <CollectionPopup placement="bottom end">{exiting => <Commands {...actions} exiting={exiting} />}</CollectionPopup>
  </MenuTrigger>
}

export interface ContextMenuProps extends Actions {
  children: ReactNode
  className?: string
}

/** Keep the pointer anchor inside the target's coordinate system, including scrolled panels. */
export function ContextMenu({ children, className = '', ...actions }: ContextMenuProps) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  function show(target: HTMLDivElement, x?: number, y?: number) {
    target.focus({ preventScroll: true })
    const point = anchor.current!
    const box = target.getBoundingClientRect()
    // Convert viewport hits to the scrollport's unscaled padding box. Keep
    // the one-pixel anchor inside it, including for keyboard invocation.
    const left = x == null || !box.width ? 0 : (x - box.left) * target.offsetWidth / box.width - target.clientLeft
    const top = y == null || !box.height ? target.clientHeight : (y - box.top) * target.offsetHeight / box.height - target.clientTop
    point.style.left = (target.scrollLeft + Math.max(0, Math.min(left, target.clientWidth - 1))) + 'px'
    point.style.top = (target.scrollTop + Math.max(0, Math.min(top, target.clientHeight - 1))) + 'px'
    setOpen(true)
  }
  return <div role="group" aria-label={actions.label} tabIndex={0} aria-haspopup="menu" aria-expanded={open}
    className={'eu-context-area ' + className}
    onContextMenu={event => {
      const origin = event.target as HTMLElement
      if (event.defaultPrevented || !actions.items.length || origin.isContentEditable ||
        origin.closest('input,textarea,[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only]')) return
      event.preventDefault()
      event.stopPropagation()
      show(event.currentTarget, event.clientX, event.clientY)
    }}
    onKeyDown={event => {
      if (event.target !== event.currentTarget || !actions.items.length) return
      if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey) || event.key === 'Enter') {
        event.preventDefault()
        show(event.currentTarget)
      }
    }}>
    {children}
    <span ref={anchor} aria-hidden="true" className="eu-context-point" />
    <CollectionPopup triggerRef={anchor} offset={2} isOpen={open} onOpenChange={setOpen} aria-label={actions.label}>
      {exiting => <Commands {...actions} exiting={exiting} close={() => setOpen(false)} />}
    </CollectionPopup>
  </div>
}
