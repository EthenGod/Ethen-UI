'use client'

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { Button } from '../components/index.js'
import { cn } from '../lib/cn.js'
import { watchContentSize } from '../lib/content-size.js'

export interface NavigationItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: ReactNode
}

export interface AppShellProps {
  brand: ReactNode
  items: readonly NavigationItem[]
  activeItem: string
  onNavigate: (id: string) => void
  children: ReactNode
  header?: ReactNode
  footer?: ReactNode
  navigationLabel?: string
  className?: string
}

const mobileQuery = '(max-width: 900px)'
function subscribeToWidth(notify: () => void) {
  const query = window.matchMedia?.(mobileQuery)
  query?.addEventListener('change', notify)
  return () => query?.removeEventListener('change', notify)
}
function isMobileWidth() {
  return window.matchMedia?.(mobileQuery).matches ?? false
}

/** A controlled application frame. Navigation remains the application's responsibility. */
export function AppShell({ brand, items, activeItem, onNavigate, children, header, footer, navigationLabel = '主导航', className }: AppShellProps) {
  const id = useId()
  const sidebarId = `${id}-navigation`
  const contentId = `${id}-content`
  const mobile = useSyncExternalStore(subscribeToWidth, isMobileWidth, () => false)
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const header = headerRef.current, sidebar = sidebarRef.current
    if (!mobile || !menuOpen || !header || !sidebar) return
    // An embedded shell may start below another toolbar, or have a wrapped header.
    const align = () => sidebar.style.setProperty('--eu-nav-top', Math.max(0, header.getBoundingClientRect().bottom) + 'px')
    align()
    const stop = watchContentSize(header, align)
    window.addEventListener('scroll', align, { capture: true, passive: true })
    window.addEventListener('resize', align)
    return () => {
      stop()
      window.removeEventListener('scroll', align, true)
      window.removeEventListener('resize', align)
    }
  }, [mobile, menuOpen])

  useLayoutEffect(() => {
    // Move focus when opening, after inert is removed and before the next keypress.
    // Resizing an already open shell must leave the user's current focus alone.
    if (!menuOpen || !isMobileWidth()) return
    const sidebar = sidebarRef.current
    const selected = sidebar?.querySelector<HTMLButtonElement>('[aria-current="page"]')
    const target = selected ?? sidebar?.querySelector<HTMLButtonElement>('button')
    target?.focus()
  }, [menuOpen])

  const navigate = (next: string) => {
    onNavigate(next)
    setMenuOpen(false)
    if (mobile) contentRef.current?.focus()
  }

  return (
    <div className={cn('eu-app-shell', className)} onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !mobile || !menuOpen) return
      if (event.target !== toggleRef.current && !sidebarRef.current?.contains(event.target as Node)) return
      event.stopPropagation()
      setMenuOpen(false)
      toggleRef.current?.focus()
    }}>
      <a className="eu-skip-link" href={`#${contentId}`}>跳到主要内容</a>
      <aside ref={sidebarRef} id={sidebarId} className="eu-app-sidebar" data-mobile-open={menuOpen} inert={mobile && !menuOpen}>
        <div className="eu-app-brand">{brand}</div>
        <nav className="eu-app-nav" aria-label={navigationLabel}>
          {items.map(item => (
            <button key={item.id} type="button" className="eu-app-nav-item" aria-current={item.id === activeItem ? 'page' : undefined}
              onClick={() => navigate(item.id)}>
              {item.icon && <span className="eu-app-nav-icon" aria-hidden="true">{item.icon}</span>}
              <span>{item.label}</span>
              {item.badge && <span className="eu-app-nav-badge">{item.badge}</span>}
            </button>
          ))}
        </nav>
        {footer && <div className="eu-app-sidebar-footer">{footer}</div>}
      </aside>
      <div className="eu-app-workspace">
        <header ref={headerRef} className="eu-app-topbar">
          <Button ref={toggleRef} type="button" isIconOnly variant="ghost" size="sm" className="eu-app-menu-toggle"
            aria-label={menuOpen ? '收起导航' : '展开导航'} aria-expanded={menuOpen} aria-controls={sidebarId}
            onPress={() => setMenuOpen(value => !value)}>
            {menuOpen ? <X data-eu-icon-action="dismiss" aria-hidden="true" size={19} /> : <Menu data-eu-icon-action="menu" aria-hidden="true" size={19} />}
          </Button>
          {header}
        </header>
        <main id={contentId} ref={contentRef} tabIndex={-1} className="eu-app-main">{children}</main>
      </div>
    </div>
  )
}
