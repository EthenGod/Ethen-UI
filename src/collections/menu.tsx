'use client'

import { cloneElement, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Menu, MenuItem, MenuTrigger } from 'react-aria-components/Menu'
import { useMenuPress } from './menu-press.js'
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
  const { previous, cancelRelease } = useMenuPress(menu)
  const visible = useRef(items)
  useLayoutEffect(() => { if (!exiting) visible.current = items }, [exiting, items])
  const commands = exiting ? visible.current : items
  const hasIcons = commands.some(item => item.icon != null)
  return <Menu ref={menu} aria-label={label} className="eu-commands" autoFocus={close ? 'first' : undefined}
    onClose={close} onAction={key => {
      // Let React Aria finish its press lifecycle even when a mouse re-enters
      // after a window exit. Its release must not invoke the command.
      if (exiting || cancelRelease.current) {
        cancelRelease.current = false
        return
      }
      close?.()
      onAction(String(key))
    }}>
    {commands.map(item => <MenuItem key={item.id} id={item.id} textValue={item.label}
      onFocus={event => {
        // Follow adjacent commands only. Home / End can span a scrolled menu.
        if (exiting) return
        const row = event.currentTarget
        if (!(row instanceof HTMLElement)) return
        const prior = previous.current
        const offset = prior?.isConnected ? prior.offsetTop - row.offsetTop : 0
        const follow = offset !== 0 && (prior === row.previousElementSibling || prior === row.nextElementSibling)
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

// A default Button moves while React Aria measures the list. Its temporary
// press pose must not resize a tall menu inside its own ResizeObserver.
function buttonAnchor(target: Element) {
  const win = target.ownerDocument.defaultView
  if (!win?.DOMMatrixReadOnly || !target.matches('.button[data-pressed=true]')) return
  const style = win.getComputedStyle(target)
  if (!style.transform || style.transform === 'none') return
  const pose = new win.DOMMatrixReadOnly(style.transform)
  if (!pose.is2D || pose.a !== pose.d || pose.a <= 0 || pose.b || pose.c || pose.e || !pose.f) return
  const box = target.getBoundingClientRect()
  const width = box.width / pose.a, height = box.height / pose.d
  const local = parseFloat(style.height)
  if (!(local > 0)) return
  const top = box.top + (box.height - height) / 2 - pose.f * height / local
  // The positioner floors the lower edge. Remove matrix rounding noise
  // before a value like 79.99999 can cost a whole CSS pixel.
  const snap = (n: number) => Math.round(n * 64) / 64
  return new win.DOMRect(box.left + (box.width - width) / 2, snap(top), width, snap(top + height) - snap(top))
}

// Keep the trigger mounted for focus restoration. A menu with no commands
// would capture focus and page scrolling without offering a way forward.
function useMenuVisibility(hasItems: boolean, controlled?: boolean, onChange?: (open: boolean) => void) {
  const [local, setLocal] = useState(false)
  const requested = controlled ?? local
  const open = hasItems && requested
  const wasOpen = useRef(false)
  function change(next: boolean) {
    if (next && !hasItems) return
    if (controlled === undefined) setLocal(next)
    onChange?.(next)
  }
  useLayoutEffect(() => {
    const emptied = wasOpen.current && !hasItems && requested
    wasOpen.current = open
    if (emptied) change(false)
  })
  return [open, change] as const
}

export function ActionMenu({ trigger, isOpen, onOpenChange, ...actions }: ActionMenuProps) {
  const hasItems = actions.items.length > 0
  const [open, change] = useMenuVisibility(hasItems, isOpen, onOpenChange)
  return <MenuTrigger isOpen={open} onOpenChange={change}>
    {hasItems ? trigger : cloneElement(trigger as ReactElement<React.AriaAttributes>, { 'aria-disabled': true })}
    <CollectionPopup placement="bottom end" getTargetRect={buttonAnchor}>
      {exiting => <Commands {...actions} exiting={exiting} />}
    </CollectionPopup>
  </MenuTrigger>
}

export interface ContextMenuProps extends Actions {
  children: ReactNode
  className?: string
}

/** Keep the pointer anchor inside the target's coordinate system, including scrolled panels. */
export function ContextMenu({ children, className = '', ...actions }: ContextMenuProps) {
  const anchor = useRef<HTMLSpanElement>(null)
  const hasItems = actions.items.length > 0
  const [open, setOpen] = useMenuVisibility(hasItems)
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
  return <div role="group" aria-label={actions.label} tabIndex={0} aria-haspopup={hasItems ? 'menu' : undefined} aria-expanded={hasItems ? open : undefined}
    className={'eu-context-area ' + className}
    onContextMenu={event => {
      const origin = event.target as HTMLElement
      if (event.defaultPrevented || !hasItems || origin.isContentEditable ||
        origin.closest('input,textarea,[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only]')) return
      // Portal events bubble through the React tree. A command can receive
      // a second right click, but it is never a new point on the target.
      const inside = event.currentTarget.contains(origin)
      if (!inside && !(open && origin.closest('.eu-collection-popup'))) return
      event.preventDefault()
      event.stopPropagation()
      if (inside) show(event.currentTarget, event.clientX, event.clientY)
    }}
    onKeyDown={event => {
      if (event.target !== event.currentTarget || !hasItems) return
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
