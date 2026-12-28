import { useCallback, useLayoutEffect, useRef, type ComponentPropsWithRef, type FocusEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from '../vendor/icons/index.js'
import { digitShift } from '../lib/digit-alignment.js'
import { cn } from '../lib/cn.js'
import { useStaticMotion } from '../lib/theme-motion.js'

type Landmark = Omit<ComponentPropsWithRef<'nav'>, 'children'>
type Ancestor = { label: string } & (
  | { href: string; onPress?: never }
  | { href?: never; onPress: () => void }
)
export type BreadcrumbProps = Landmark & { ancestors: readonly Ancestor[]; current: string }
export type PaginationProps = Landmark & { page: number; pageCount: number } & (
  | { onPageChange: (page: number) => void; hrefForPage?: never }
  | { hrefForPage: (page: number) => string; onPageChange?: never }
)
export type KbdProps = ComponentPropsWithRef<'kbd'>

export function Breadcrumb({ ancestors, current, className, ...props }: BreadcrumbProps) {
  // Keep each path slot mounted when it changes between current and ancestor.
  const items = ancestors.map((item, index) => <li key={index}>
    {item.href !== undefined ? <a href={item.href}>{item.label}</a>
      : <button type="button" onClick={item.onPress}>{item.label}</button>}
    <ChevronRight size={14} aria-hidden="true" />
  </li>)
  items.push(<li key={ancestors.length} aria-current="page"><span>{current}</span></li>)
  return <nav aria-label="面包屑" {...props} className={cn('eu-crumbs', className)}>
    <ol role="list">{items}</ol>
  </nav>
}

// Compare slots in the current layout, so a resize or a direction change
// never replays old screen coordinates. Only the decorative layers move.
function usePageMotion(page: number, start: number, count: number, reduced: boolean) {
  const marker = useRef<HTMLSpanElement>(null)
  const previous = useRef({ page, start, count, reduced })
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = { page, start, count, reduced }
    const active = marker.current
    const nav = active?.parentElement?.parentElement
    if (!active || !nav) return
    if (reduced) {
      // Retained labels outlive their animation. Clear the old direction
      // once so enabling motion cannot replay a stale page change.
      if (!old.reduced) {
        for (const el of nav.querySelectorAll<HTMLElement>('[data-eu-page-motion]')) {
          el.removeAttribute('data-eu-page-motion')
          el.style.removeProperty('--eu-page-shift')
        }
        for (const slot of nav.querySelectorAll<HTMLElement>(':scope > :is(a,button)')) {
          slot.style.removeProperty('--eu-page-shift')
          slot.style.removeProperty('--eu-page-from')
        }
      }
      return
    }
    if (old.count !== count || old.page === page) return
    const labels = Array.from(nav.querySelectorAll<HTMLElement>('.eu-page-number'))
    const slots = labels.map(label => label.parentElement!)
    if (slots.some(slot => slot.offsetTop !== slots[0].offsetTop)) return
    const offsets = slots.map(slot => slot.offsetLeft)
    function slide(node: HTMLElement, delta: number, origin = node) {
      if (!delta) return
      // Number and hover share their origin. The marker has its own.
      origin.style.setProperty('--eu-page-shift', delta + 'px')
      node.dataset.euPageMotion = 'slide'
    }
    slide(active, offsets[old.page - old.start] - offsets[page - start])
    const shift = start - old.start
    if (Math.abs(shift) !== 1) return
    labels.forEach((label, i) => {
      const x = offsets[i + shift]
      if (x === undefined) label.dataset.euPageMotion = 'enter'
      else slide(label, x - offsets[i], slots[i])
    })
  }, [page, start, count, reduced])
  return marker
}

// Keep a bounded window even for remote collections with millions of pages.
export function Pagination({ page, pageCount, onPageChange, hrefForPage, className, ...props }: PaginationProps) {
  // The page window can shift under the same focused button. Remount only
  // its stroke, never the button, and don't sweep across wrapped rows.
  const reduced = useStaticMotion()
  const position = useRef<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => { if (reduced) position.current = null }, [reduced])
  const moveStroke = useCallback((target: HTMLElement, from: typeof position.current) => {
    const left = target.offsetLeft, top = target.offsetTop
    target.style.setProperty('--eu-page-from', (from?.top === top ? from.left - left : 0) + 'px')
    position.current = { left, top }
  }, [])
  function pageFocus({ currentTarget: target, relatedTarget: from }: FocusEvent<HTMLElement>) {
    if (reduced) return
    moveStroke(target, from instanceof HTMLElement && from.parentElement === target.parentElement
      ? { left: from.offsetLeft, top: from.offsetTop } : null)
  }
  const placeStroke = useCallback((stroke: HTMLSpanElement | null) => {
    const target = stroke?.parentElement
    if (!reduced && target && target === target.ownerDocument.activeElement) moveStroke(target, position.current)
  }, [moveStroke, reduced])

  // A refresh may remove just the focused control, leaving the pager mounted.
  const restore = useRef<HTMLElement | null>(null)
  const watch = useCallback((node: HTMLElement | null) => {
    if (!node) return
    return () => {
      if (node === node.ownerDocument.activeElement) restore.current = node.parentElement
    }
  }, [])
  useLayoutEffect(() => {
    const nav = restore.current
    restore.current = null
    if (nav?.isConnected && nav.ownerDocument.activeElement === nav.ownerDocument.body) {
      nav.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    }
  })
  const current = Number.isSafeInteger(page) ? Math.min(pageCount, Math.max(1, page)) : 1
  const start = Math.max(1, Math.min(current - 1, pageCount - 2))
  const marker = usePageMotion(current, start, pageCount, reduced)
  if (!Number.isSafeInteger(pageCount) || pageCount < 2) return null
  const pages = Array.from({ length: Math.min(3, pageCount) }, (_, i) => start + i)

  function control(target: number, label: string, content: ReactNode, key: string | number) {
    const disabled = target < 1 || target > pageCount
    const active = target === current
    const attrs = { ref: watch, onFocus: pageFocus, 'aria-label': label, 'aria-current': active ? 'page' as const : undefined }
    const face = typeof key === 'number' ? <>
      {active && <span ref={marker} className="eu-page-marker" aria-hidden="true" />}
      <span key={start} className="eu-page-number" style={{ left: digitShift(String(target)) + 'em' }}>{content}</span>
    </> : content
    const stroke = <span key={start} ref={placeStroke} className="eu-page-stroke" aria-hidden="true" />
    if (hrefForPage && !disabled) {
      return <a key={key} {...attrs} href={hrefForPage(target)}>{face}{stroke}</a>
    }
    // Keep the arrow focused when a keyboard user reaches the boundary.
    return <button key={key} {...attrs} type="button" aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled && !active) onPageChange?.(target) }}>{face}{stroke}</button>
  }

  return <nav aria-label="分页" {...props} className={cn('eu-pages', className)}>
    {control(current - 1, '上一页', <ChevronLeft size={17} aria-hidden="true" />, 'previous')}
    {pages.map(n => control(n, '第 ' + n + ' 页，共 ' + pageCount + ' 页', n, n))}
    {control(current + 1, '下一页', <ChevronRight size={17} aria-hidden="true" />, 'next')}
  </nav>
}

export function Kbd({ className, ...props }: KbdProps) {
  return <kbd {...props} className={cn('eu-kbd', className)} />
}
