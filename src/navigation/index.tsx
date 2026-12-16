import type { ComponentPropsWithRef, ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../lib/cn.js'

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
  return <nav aria-label="面包屑" {...props} className={cn('eu-crumbs', className)}>
    <ol role="list">
      {ancestors.map((item, index) => <li key={index}>
        {item.href !== undefined ? <a href={item.href}>{item.label}</a>
          : <button type="button" onClick={item.onPress}>{item.label}</button>}
        <ChevronRight size={14} aria-hidden="true" />
      </li>)}
      <li aria-current="page"><span>{current}</span></li>
    </ol>
  </nav>
}

// Keep a bounded window even for remote collections with millions of pages.
export function Pagination({ page, pageCount, onPageChange, hrefForPage, className, ...props }: PaginationProps) {
  if (!Number.isSafeInteger(pageCount) || pageCount < 2) return null
  const current = Number.isSafeInteger(page) ? Math.min(pageCount, Math.max(1, page)) : 1
  const start = Math.max(1, Math.min(current - 1, pageCount - 2))
  const pages = Array.from({ length: Math.min(3, pageCount) }, (_, i) => start + i)

  function control(target: number, label: string, content: ReactNode, key: string | number) {
    const disabled = target < 1 || target > pageCount
    const active = target === current
    const attrs = { 'aria-label': label, 'aria-current': active ? 'page' as const : undefined }
    if (hrefForPage && !disabled) {
      return <a key={key} {...attrs} href={hrefForPage(target)}>{content}</a>
    }
    // Keep the arrow focused when a keyboard user reaches the boundary.
    return <button key={key} {...attrs} type="button" aria-disabled={disabled || undefined}
      onClick={() => { if (!disabled && !active) onPageChange?.(target) }}>{content}</button>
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
