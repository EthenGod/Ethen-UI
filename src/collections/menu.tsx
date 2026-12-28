'use client'

import { cloneElement, createContext, memo, useContext, useLayoutEffect, useMemo, useRef, type ReactElement, type ReactNode, type RefObject } from 'react'
import { Collection } from 'react-aria-components/Collection'
import { Menu, MenuItem, MenuTrigger } from 'react-aria-components/Menu'
import { useEffectEvent } from '@react-aria/utils'
import { useMenuPress } from './menu-press.js'
import { CollectionPopup, usePopupVisibility } from './popup.js'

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

// Keep an open menu's trigger and collection independent. Input updates
// can recreate either without changing the other or its focus scope.
const MenuContent = /* @__PURE__ */ createContext<{ items: readonly ActionItem[]; trigger?: ReactElement }>({ items: [] })

type Command = Omit<ActionItem, 'icon'>
type Snapshot = { items: Command[]; icons: Map<string, ReactNode> }
const empty: Snapshot = { items: [], icons: new Map() }
const VisibleCommands = /* @__PURE__ */ createContext(empty)

// Keep icon updates independent of React Aria's cached collection. A new
// icon must render, but should not recreate focus and keyboard metadata.
function snapshot(items: readonly ActionItem[], previous: Snapshot): Snapshot {
  // Most host edits keep the commands, even when they supply fresh
  // objects. Allocate a new list only at the first semantic difference.
  let commands: Command[] | undefined
  let iconsChanged = false, iconCount = 0
  for (let i = 0; i < items.length; i++) {
    const { id, label, icon, isDisabled, destructive } = items[i]
    if (icon != null) {
      iconCount++
      if (!Object.is(previous.icons.get(id), icon)) iconsChanged = true
    }
    const prior = previous.items[i]
    if (prior && prior.id === id && prior.label === label && prior.isDisabled === isDisabled &&
        prior.destructive === destructive) {
      commands?.push(prior)
    } else {
      commands ??= previous.items.slice(0, i)
      commands.push({ id, label, isDisabled, destructive })
    }
  }
  if (!commands && items.length !== previous.items.length) commands = previous.items.slice(0, items.length)
  if (!iconsChanged && iconCount === previous.icons.size) {
    return commands ? { items: commands, icons: previous.icons } : previous
  }
  const icons = new Map<string, ReactNode>()
  for (const { id, icon } of items) if (icon != null) icons.set(id, icon)
  return { items: commands ?? previous.items, icons }
}

function CommandIcon({ id }: { id: string }) {
  const { icons } = useContext(VisibleCommands)
  return <span aria-hidden="true">{icons.get(id)}</span>
}

function CommandItems({ exiting, follow }: { exiting: boolean; follow: (row: HTMLElement) => void }) {
  const { items: commands, icons } = useContext(VisibleCommands)
  const hasIcons = icons.size > 0
  // A cached item must still see the current closing state. Do not
  // invalidate the whole collection just to suppress input during exit.
  const onFocus = useEffectEvent((event: React.FocusEvent<Element>) => {
    if (!exiting && event.currentTarget instanceof HTMLElement) follow(event.currentTarget)
  })
  const onPointerMove = useEffectEvent((event: React.PointerEvent<HTMLElement>) => {
    // A keyboard move can leave the pointer inside the previous item.
    // HoverStart won't fire again until it leaves and re-enters.
    const el = event.currentTarget
    if (!exiting && event.pointerType === 'mouse' && el.ownerDocument.activeElement !== el) {
      el.focus({ preventScroll: true })
    }
  })
  // An icon-only edit is consumed directly by CommandIcon. It need not
  // revisit the collection or rebuild its focus and typeahead metadata.
  return useMemo(() => <Collection items={commands} dependencies={[hasIcons, onFocus, onPointerMove]}>
    {item => <MenuItem id={item.id} textValue={item.label}
      onFocus={onFocus} onPointerMove={item.isDisabled ? undefined : onPointerMove}
      className="eu-command" isDisabled={item.isDisabled} data-destructive={item.destructive || undefined}>
      <span className="eu-command-content">
        {hasIcons && <CommandIcon id={item.id} />}<span>{item.label}</span>
      </span>
    </MenuItem>}
  </Collection>, [commands, hasIcons, onFocus, onPointerMove])
}

type CommandProps = Pick<Actions, 'label' | 'onAction'>
type ListProps = CommandProps & { close?: () => void; exiting: boolean }
function Commands(props: ListProps) {
  const { items } = useContext(MenuContent)
  // Acting may rename a record in place. Hold the last committed text
  // and icons until exit finishes or the menu opens again.
  const visible = useRef(empty)
  const next = props.exiting ? visible.current : snapshot(items, visible.current)
  useLayoutEffect(() => { visible.current = next }, [next])
  return <VisibleCommands.Provider value={next}><CommandList {...props} /></VisibleCommands.Provider>
}

const CommandList = /* @__PURE__ */ memo(function CommandList({ label, onAction, close, exiting }: ListProps) {
  const menu = useRef<HTMLDivElement>(null)
  const { follow, cancelRelease } = useMenuPress(menu, exiting)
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
    <CommandItems exiting={exiting} follow={follow} />
  </Menu>
})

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

function Opener() { return useContext(MenuContent).trigger }

const MenuAnchor = /* @__PURE__ */ memo(function MenuAnchor({ open, change, ...actions }: CommandProps & {
  open: boolean; change: (value: boolean) => void
}) {
  return <MenuTrigger isOpen={open} onOpenChange={change}>
    <Opener />
    <CollectionPopup placement="bottom end" getTargetRect={buttonAnchor}>
      {exiting => <Commands {...actions} exiting={exiting} />}
    </CollectionPopup>
  </MenuTrigger>
})

export function ActionMenu({ trigger, isOpen, onOpenChange, items, label, onAction }: ActionMenuProps) {
  const hasItems = items.length > 0
  const [open, change] = usePopupVisibility(hasItems, isOpen, onOpenChange)
  const invoke = useEffectEvent(onAction)
  const button = hasItems ? trigger : cloneElement(trigger as ReactElement<React.AriaAttributes>, { 'aria-disabled': true })
  return <MenuContent.Provider value={{ trigger: button, items }}>
    <MenuAnchor open={open} change={change} label={label} onAction={invoke} />
  </MenuContent.Provider>
}

export interface ContextMenuProps extends Actions {
  children: ReactNode
  className?: string
}

// Like MenuAnchor, keep the portal stable while its trigger rerenders.
// Commands still receives every edit through MenuContent, including
// changes to the same input array.
const ContextPopup = /* @__PURE__ */ memo(function ContextPopup({ anchor, open, change, ...actions }: CommandProps & {
  anchor: RefObject<HTMLSpanElement | null>; open: boolean; change: (value: boolean) => void
}) {
  const close = useEffectEvent(() => change(false))
  return <CollectionPopup triggerRef={anchor} offset={2} isOpen={open} onOpenChange={change} aria-label={actions.label}>
    {exiting => <Commands {...actions} exiting={exiting} close={close} />}
  </CollectionPopup>
})

/** Keep the pointer anchor inside the target's coordinate system, including scrolled panels. */
export function ContextMenu({ children, className = '', ...actions }: ContextMenuProps) {
  const anchor = useRef<HTMLSpanElement>(null)
  const hasItems = actions.items.length > 0
  const [open, setOpen] = usePopupVisibility(hasItems)
  const invoke = useEffectEvent(actions.onAction)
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
    <MenuContent.Provider value={{ items: actions.items }}>
      <ContextPopup anchor={anchor} open={open} change={setOpen} label={actions.label} onAction={invoke} />
    </MenuContent.Provider>
  </div>
}
