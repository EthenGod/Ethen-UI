'use client'
import { useState, type Key, type ReactNode } from 'react'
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
  const size = 10
  const count = Math.ceil(items.length / size)
  const page = Math.min(requested, Math.max(1, count))
  const start = (page - 1) * size
  return <section>
    <Breadcrumb ancestors={ancestors} current={current} />
    <p role="status">{count ? `第 ${page} / ${count} 页，共 ${items.length} 条` : '没有记录'}</p>
    {count ? <ul>{items.slice(start, start + size).map(item =>
      <li key={getKey(item)}>{renderItem(item)}</li>)}</ul> : <EmptyState title="暂无内容" />}
    <Pagination page={page} pageCount={count} onPageChange={setPage} />
    {count > 1 && <small><Kbd>Tab</Kbd> 选择页码，<Kbd>Enter</Kbd> 确认</small>}
  </section>
}
