'use client'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Collapsible } from './disclosure.js'
import { classes } from './state.js'

export interface SidebarItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: ReactNode
  disabled?: boolean
  href?: string
  children?: readonly SidebarItem[]
}
export interface SidebarProps {
  label: string
  items: readonly SidebarItem[]
  activeItem?: string
  onNavigate?: (id: string) => void
  collapsed?: boolean
  defaultCollapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  /** Optional per-app key. No storage access in controlled mode. */
  storageKey?: string
  header?: ReactNode
  footer?: ReactNode
  className?: string
  expandLabel?: string
  collapseLabel?: string
}

function contains(items: readonly SidebarItem[], current?: string): boolean {
  return items.some(item => item.id === current || !!item.children && contains(item.children, current))
}

export function Sidebar({label, items, activeItem, onNavigate, collapsed, defaultCollapsed = false,
  onCollapsedChange, storageKey, header, footer, className, collapseLabel = '折叠侧栏', expandLabel = '展开侧栏'}: SidebarProps) {
  const [local, setLocal] = useState(defaultCollapsed)
  const folded = collapsed ?? local
  const [groups, setGroups] = useState<ReadonlyMap<string, boolean>>(new Map())
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const nav = useRef<HTMLElement>(null)
  const controlled = collapsed !== undefined
  useLayoutEffect(() => {
    if (!storageKey || controlled) return
    try {
      const saved = localStorage.getItem(storageKey)
      setLocal(saved === 'true' || saved !== 'false' && defaultCollapsed)
    } catch { /* Private browsing may disallow persistence. */ }
  }, [storageKey, controlled, defaultCollapsed])
  useLayoutEffect(() => {
    if (folded && nav.current?.contains(nav.current.ownerDocument.activeElement)) trigger.current?.focus()
  }, [folded])
  function resize(value: boolean) {
    if (!controlled) {
      setLocal(value)
      if (storageKey) try { localStorage.setItem(storageKey, String(value)) } catch { /* Memory still works. */ }
    }
    onCollapsedChange?.(value)
  }
  function branches(nodes: readonly SidebarItem[], depth: number): ReactNode {
    return <ul>{nodes.map(item => {
      const {label: text, children, disabled, href} = item
      const compact = folded && depth === 0
      const content = <>
        {item.icon != null ? <span aria-hidden="true">{item.icon}</span> : compact && <span aria-hidden="true">{Array.from(text)[0]}</span>}
        <span className="eu-sidebar-copy">{text}</span>
        {item.badge != null && <span className="eu-sidebar-badge">{item.badge}</span>}
      </>
      const attrs = { 'aria-current': activeItem === item.id ? 'page' as const : undefined,
        'aria-label': text, title: compact ? text : undefined, className:'eu-sidebar-link' }
      const nested = children && children.length > 0
      return <li key={item.id}>{nested ?
        <Collapsible label={text} trigger={content} disabled={disabled}
          open={!disabled && !folded && (groups.get(item.id) ?? contains(children, activeItem))}
          onOpenChange={open => {
            if (folded) resize(false)
            setGroups(prev => new Map(prev).set(item.id, open))
          }}>
          {branches(children, depth + 1)}
        </Collapsible>
        : href && !disabled
          ? <a {...attrs} href={href} onClick={e => {
              if (!(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) onNavigate?.(item.id)
            }}>{content}</a>
          : <button type="button" disabled={disabled} {...attrs} onClick={() => onNavigate?.(item.id)}>{content}</button>}
      </li>
    })}</ul>
  }
  return <aside className={classes('eu-sidebar', className)} data-collapsed={folded}>
    <div className="eu-sidebar-heading">
      {header && <div hidden={folded}>{header}</div>}
      <button ref={trigger} type="button" aria-label={folded ? expandLabel : collapseLabel}
        aria-expanded={!folded} aria-controls={id} onClick={() => resize(!folded)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="2.5" y="4" width="19" height="16" rx="4"/><path d="M9 4v16"/>
        </svg>
      </button>
    </div>
    <nav ref={nav} id={id} aria-label={label}>{branches(items,0)}</nav>
    {footer && <div hidden={folded}>{footer}</div>}
  </aside>
}
