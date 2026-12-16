'use client'
import { useCallback, useRef, useState, type Key, type ReactNode } from 'react'
import { Breadcrumb, EmptyState, Kbd, Pagination, type BreadcrumbProps } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

/** Mount inside Theme. Change the React key when applying a new search or filter. */
export function PagedList<T>({ ancestors, current, items, getKey, renderItem }: {
  ancestors: BreadcrumbProps['ancestors']
  current: string
  items: readonly T[]
  getKey: (item: T) => Key
  renderItem: (item: T) => ReactNode
}) {
  const [requested, setPage] = useState(1)
  const path = useRef<HTMLElement>(null)
  const status = useRef<HTMLDivElement>(null)
  // React 19 detaches this ref before removing the pager from the document.
  const pager = useCallback((node: HTMLElement | null) => {
    if (!node) return
    return () => {
      if (!node.contains(node.ownerDocument.activeElement)) return
      const parents = path.current?.querySelectorAll<HTMLElement>('a[href], button')
      const target = parents?.[parents.length - 1] ?? status.current
      target?.focus()
    }
  }, [])
  const size = 10
  const count = Math.ceil(items.length / size)
  const page = Math.min(requested, Math.max(1, count))
  const start = (page - 1) * size
  return <section>
    <Breadcrumb ref={path} ancestors={ancestors} current={current} />
    <div ref={status} role="status" aria-atomic="true" tabIndex={-1}>
      {count ? <p>第 {page} / {count} 页，共 {items.length} 条</p> : <EmptyState title="暂无内容" />}
    </div>
    {count > 0 && <ul>{items.slice(start, start + size).map(item =>
      <li key={getKey(item)}>{renderItem(item)}</li>)}</ul>}
    <Pagination ref={pager} page={page} pageCount={count} onPageChange={setPage} />
    {count > 1 && <small style={{ fontSize: "var(--eu-type-caption)" }}><Kbd>Tab</Kbd> 选择页码，<Kbd>Enter</Kbd> 确认</small>}
  </section>
}
