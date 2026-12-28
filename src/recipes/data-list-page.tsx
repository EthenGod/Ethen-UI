'use client'

import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { SearchX } from '../vendor/icons/index.js'
import { Button, EmptyState, Notice, PageHeader, SearchInput, SelectField, Skeleton } from '../components/index.js'
import { cn } from '../lib/cn.js'
import { useTheme } from '../theme.js'
import { DataListRows } from './data-list-rows.js'

export interface ListFilter<T> {
  value: string
  onChange: (value: string) => void
  options: readonly { id: string; label: string }[]
  getValue: (item: T) => string
  allValue?: string
  label?: string
}

export interface DataListPageProps<T> {
  title: string
  description?: string
  items: readonly T[]
  getKey: (item: T) => string
  getSearchText: (item: T) => string
  /** Row content must not contain interactive controls because the row is a button. */
  renderItem: (item: T) => ReactNode
  search: string
  onSearchChange: (value: string) => void
  filter?: ListFilter<T>
  selectedKey?: string | null
  onSelect: (item: T) => void
  loading?: boolean
  /** The current items remain valid and actionable while more data arrives. */
  refreshing?: boolean
  error?: string
  onRetry?: () => void
  actions?: ReactNode
  listHeader?: ReactNode
  emptyTitle?: string
  emptyDescription?: string
  className?: string
}

export function DataListPage<T>({ title, description, items, getKey, getSearchText, renderItem, search, onSearchChange, filter, selectedKey, onSelect, loading = false, refreshing = false, error, onRetry, actions, listHeader, emptyTitle = '这里还没有内容', emptyDescription = '添加第一条记录，开始整理你的工作。', className }: DataListPageProps<T>) {
  const query = search.trim().toLocaleLowerCase()
  const allValue = filter?.allValue ?? 'all'
  const hasFilter = Boolean(query || (filter && filter.value !== allValue))
  const filtered = useMemo(() => {
    const activeFilter = filter && filter.value !== allValue ? filter : undefined
    if (!query && !activeFilter) return items
    return items.filter(item =>
      (!activeFilter || activeFilter.getValue(item) === activeFilter.value) &&
      (!query || getSearchText(item).toLocaleLowerCase().includes(query)))
  }, [items, query, getSearchText, filter, allValue])

  const { reducedMotion } = useTheme()

  const searchField = useRef<HTMLInputElement>(null)
  // Restore only when a keyboard-focused action actually leaves the page.
  // A pending retry may finish after focus has already moved elsewhere.
  const resultState = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    return () => {
      const active = node.ownerDocument.activeElement
      if (active?.matches(':focus-visible') && node.contains(active)) searchField.current?.focus()
    }
  }, [])

  // Never cache old items here. The caller owns their validity and identity.
  const blocking = loading || (refreshing && !items.length && !error)
  const updating = refreshing && !blocking && !error
  const summary = blocking ? '正在加载…' : error ? '载入失败' :
    `显示 ${filtered.length} 项，共 ${items.length} 项${updating ? '，正在更新…' : ''}`

  const clearFilters = () => {
    onSearchChange('')
    filter?.onChange(allValue)
  }

  return (
    <section className={cn('eu-data-page', className)}>
      <PageHeader title={title} description={description} actions={actions} />
      <div className="eu-data-toolbar">
        <SearchInput ref={searchField} label={`搜索${title}`} placeholder="搜索名称或关键词…" value={search} onValueChange={onSearchChange} />
        {filter && <SelectField label={filter.label ?? '筛选状态'} items={[...filter.options]} value={filter.value} onValueChange={value => filter.onChange(value ?? allValue)} />}
      </div>
      <div className="eu-data-summary" role="status">{summary}</div>
      <div className="eu-data-results" aria-busy={blocking || updating}>
        {blocking ? (
          <div className="eu-data-skeleton" aria-label="正在加载列表">
            {Array.from({ length: Math.min(filtered.length || 4, 4) }, (_, index) => <div key={index}
              className="eu-data-skeleton-row" aria-hidden="true" data-eu-skeleton-sweep="" data-eu-skeleton-active=""
              style={{ height: `var(--eu-loading-row-${index}, auto)` }}>
              <Skeleton className="eu-data-skeleton-thumb" data-eu-skeleton-part="" />
              <div className="eu-data-skeleton-lines">
                <Skeleton data-eu-skeleton-part="" />
                <Skeleton data-eu-skeleton-part="" />
              </div>
            </div>)}
          </div>
        ) : error ? (
          <Notice ref={resultState} tone="danger" title="无法载入内容" action={onRetry && <Button size="sm" variant="secondary" onPress={onRetry}>重试</Button>}>{error}</Notice>
        ) : filtered.length === 0 ? (
          <EmptyState ref={resultState} title={hasFilter ? '没有匹配结果' : emptyTitle} description={hasFilter ? '试试其他关键词，或清除筛选条件。' : emptyDescription}
            icon={hasFilter ? <SearchX data-eu-icon-entry="empty-search" size={25} /> : undefined} action={hasFilter && <Button variant="secondary" onPress={clearFilters}>清除筛选</Button>} />
        ) : (
          <div className="eu-data-list-container">
            {listHeader && <div className="eu-data-list-heading" aria-hidden="true">{listHeader}</div>}
            <DataListRows label={title} reduced={reducedMotion}>
              {filtered.map(item => {
                const key = getKey(item)
                return <li key={key}><button type="button" className="eu-data-row" data-selected={key === selectedKey} aria-current={key === selectedKey ? 'true' : undefined} onClick={() => onSelect(item)}>{renderItem(item)}</button></li>
              })}
            </DataListRows>
          </div>
        )}
      </div>
    </section>
  )
}
