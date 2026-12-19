'use client'

import { memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

export interface DataColumn<Row> {
  id: string
  label: string
  render: (row: Row) => ReactNode
  /** Omit for columns that must retain their input order. */
  compare?: (a: Row, b: Row) => number
  /** Direction when activating this column, including after sorting another column. */
  defaultSortDirection?: TableSort['direction']
  align?: 'start' | 'end' | 'center'
  /** Maximum line width for the heading and content, excluding cell padding. Numbers are CSS pixels. */
  maxWidth?: CSSProperties['maxWidth']
}
export interface TableSort {
  column: string
  direction: 'ascending' | 'descending'
}
export interface DataTableProps<Row> {
  label: string
  rows: readonly Row[]
  columns: readonly DataColumn<Row>[]
  getRowKey: (row: Row) => string
  sort?: TableSort | null
  defaultSort?: { column: string; direction?: TableSort['direction'] }
  onSortChange?: (sort: TableSort) => void
  /** Provide a readable row name to enable multi-selection. */
  getRowLabel?: (row: Row) => string
  /** Also allow clicks on non-interactive cell content to toggle selection. */
  selectOnRowClick?: boolean
  selectedKeys?: readonly string[]
  defaultSelectedKeys?: readonly string[]
  onSelectionChange?: (keys: string[]) => void
  isRowDisabled?: (row: Row) => boolean
  emptyContent?: ReactNode
  className?: string
}

function Selection({ label, checked, disabled, onChange }: {
  label: string; checked: boolean | 'mixed'; disabled: boolean; onChange: () => void
}) {
  return <label className="eu-row-check">
    <input type="checkbox" aria-label={label} checked={checked === true} disabled={disabled}
      ref={el => { if (el) el.indeterminate = checked === 'mixed' }}
      onChange={event => {
        // The browser clears indeterminate before firing change. A controlled
        // parent may decline this request without committing another render.
        if (checked === 'mixed') event.currentTarget.indeterminate = true
        onChange()
      }} />
    <span aria-hidden="true">
      <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor"
        strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 7 5.25 10.25 12 3.5" pathLength="1" />
      </svg>
    </span>
  </label>
}

interface RowPath {
  row: HTMLTableRowElement
  top: number
  height: number
  delta: number
  opacity: number
  frames: Keyframe[]
}

// Plan once, without frame callbacks or layout reads. Give fixed rows and
// checked records priority at crossings. Fade rows only at crossings.
function planRowPaths(paths: RowPath[]) {
  const rank = (path: RowPath) => !path.delta && path.opacity === 1 ? 3 :
    path.opacity * (path.row.hasAttribute('data-selected') ? 2 : 1)
  paths.sort((a, b) => rank(b) - rank(a) || Math.abs(b.delta) - Math.abs(a.delta))
  for (let frame = 0; frame <= 36; frame++) {
    const t = frame / 36
    const occupied: { center: number; height: number }[] = []
    for (const path of paths) {
      const { top, height, delta, opacity } = path
      if (!delta && opacity === 1) {
        occupied.push({ center: top + height / 2, height })
        continue
      }
      // Start every row together. Long paths lead into the crossing, then
      // both speed and acceleration go to zero at the destination.
      const lead = Math.min(1, Math.abs(delta) / (3 * height))
      const offset = delta * (1 - t) ** 3 * (1 + (3 - lead) * t)
      const center = top + height / 2 + offset
      let alpha = 1 - (1 - opacity) * (1 - t) ** 4
      for (const other of occupied) {
        const distance = Math.abs(center - other.center) / ((height + other.height) / 2)
        const gap = Math.min(1, Math.max(0, (distance - .5) / .45))
        alpha = Math.min(alpha, gap * gap * (3 - 2 * gap))
      }
      if (frame === 0) alpha = opacity
      occupied.push({ center, height })
      path.frames.push({ transform: 'translateY(' + offset + 'px)', opacity: alpha })
    }
  }
}

// A sort changes DOM order immediately for AT. Animate only the visual displacement
// of surviving rows, restoring interrupted moves from the currently painted position.
function useRowMotion(sort: TableSort | null, data: readonly unknown[]) {
  const body = useRef<HTMLTableSectionElement>(null)
  const reduced = useContext(ThemeMotionContext)
  const previous = useRef(new Map<HTMLTableRowElement, number>())
  const animations = useRef(new Map<HTMLTableRowElement, Animation>())
  const last = useRef(sort)
  useLayoutEffect(() => {
    const changed = last.current?.column !== sort?.column || last.current?.direction !== sort?.direction
    last.current = sort
    const current = animations.current
    const stop = () => {
      for (const move of current.values()) move.cancel()
      current.clear()
    }
    if (reduced || window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) {
      stop()
      previous.current.clear()
      return
    }
    const section = body.current!
    const rows = Array.from(section.rows)
    const positions = new Map(rows.map(row => [row, row.offsetTop]))
    if (changed && rows.length) {
      // Keep destinations within one full travel of the viewport. A visible
      // row can move past the edge; dropping it immediately leaves a gap at
      // its origin while the incoming row still occupies its destination.
      const first = positions.get(rows[0])!
      const origin = section.getBoundingClientRect().top - first
      const height = window.innerHeight
      const reach = Math.min(300, height)
      const paths: RowPath[] = []
      for (const row of rows) {
        const top = positions.get(row)!
        const y = origin + top
        if (y > height + reach || y + row.offsetHeight < -reach) continue
        const style = current.has(row) ? getComputedStyle(row) : null
        const offset = style && style.transform !== 'none' ? new DOMMatrixReadOnly(style.transform).m42 : 0
        const delta = (previous.current.get(row) ?? top) + offset - top
        // Distant arrivals should not sweep across an entire viewport.
        const near = Math.abs(delta) <= reach
        paths.push({ row, top, height: row.offsetHeight,
          delta: near ? delta : Math.sign(delta) * 10,
          opacity: near ? Number(style?.opacity ?? 1) : 0,
          frames: [],
        })
      }
      stop()
      planRowPaths(paths)
      for (const { row, frames } of paths) {
        if (!frames.length || !row.animate) continue
        const move = row.animate(frames, { duration: 305 })
        current.set(row, move)
        move.onfinish = () => { if (current.get(row) === move) current.delete(row) }
      }
    }
    previous.current = positions
  }, [sort?.column, sort?.direction, data, reduced])
  return body
}

const DataRow = memo(function DataRow({ cells, rowKey, label, selected, disabled, selectOnRowClick, onToggle }: {
  cells: ReactNode; rowKey: string; label?: string
  selected: boolean; disabled: boolean; selectOnRowClick: boolean; onToggle: (key: string) => void
}) {
  const clickable = label !== undefined && selectOnRowClick && !disabled
  function selectRow(event: React.MouseEvent<HTMLTableRowElement>) {
    const target = event.target as Element
    const control = target.closest('a,button,label,input,select,textarea,summary,[contenteditable],[tabindex],[role]')
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      target.closest('tr') !== event.currentTarget ||
      (control && event.currentTarget.contains(control)) ||
      target.ownerDocument.getSelection()?.isCollapsed === false) return
    event.currentTarget.querySelector<HTMLInputElement>('.eu-row-check input')?.focus({ preventScroll: true })
    onToggle(rowKey)
  }
  return <tr data-selected={selected || undefined} data-selectable={clickable || undefined}
    onClick={clickable ? selectRow : undefined}>
    {label !== undefined && <td><Selection label={'选择' + label} checked={selected}
      disabled={disabled} onChange={() => onToggle(rowKey)} /></td>}
    {cells}
  </tr>
})

export function DataTable<Row>({ label, rows, columns, getRowKey, sort, defaultSort, onSortChange,
  getRowLabel, selectOnRowClick = false, selectedKeys, defaultSelectedKeys, onSelectionChange, isRowDisabled,
  emptyContent = '暂无数据', className = '' }: DataTableProps<Row>) {
  const [localSort, setSort] = useState<TableSort | null>(() => {
    if (!defaultSort) return null
    const { column, direction } = defaultSort
    return { column, direction: direction ?? columns.find(col => col.id === column)?.defaultSortDirection ?? 'ascending' }
  })
  const [localKeys, setKeys] = useState<readonly string[]>(defaultSelectedKeys ?? [])
  const order = sort === undefined ? localSort : sort
  const compare = columns.find(col => col.id === order?.column)?.compare
  const direction = order?.direction === 'descending' ? -1 : 1
  // Cache cells for this input array, not by row identity. A refreshed
  // array can carry updated objects, even when the keys have not changed.
  const records = useMemo(() => rows.map(row => ({
    row,
    cells: columns.map(column => <td key={column.id} data-align={column.align}>
      <div className="eu-cell-content" data-eu-selectable="" style={{ maxWidth: column.maxWidth }}>{column.render(row)}</div>
    </td>),
  })), [rows, columns])
  const ordered = useMemo(() => compare ? [...records].sort((a, b) => direction * compare(a.row, b.row)) : records,
    [records, compare, direction])
  const body = useRowMotion(compare ? order : null, ordered)
  const selected = new Set(selectedKeys ?? localKeys)
  function toggle(keys: string[], remove: boolean) {
    const next = new Set(selected)
    for (const key of keys) remove ? next.delete(key) : next.add(key)
    const values = [...next]
    if (selectedKeys === undefined) setKeys(values)
    onSelectionChange?.(values)
  }
  // Keep row props stable even when a controlled parent replaces its callback.
  // Events read only the most recently committed selection.
  const toggleRef = useRef<(key: string) => void>(() => {})
  useLayoutEffect(() => { toggleRef.current = key => toggle([key], selected.has(key)) })
  const toggleRow = useCallback((key: string) => toggleRef.current(key), [])
  // Reuse unchanged row elements across selection changes. Both variants
  // share the same cells and key, so only one subtree is ever mounted.
  const data = useMemo(() => ordered.map(({ row, cells }) => {
    const key = getRowKey(row)
    const label = getRowLabel?.(row)
    const disabled = !!isRowDisabled?.(row)
    const item = (checked: boolean) => <DataRow key={key} rowKey={key} cells={cells}
      label={label} disabled={disabled} selected={checked}
      selectOnRowClick={selectOnRowClick} onToggle={toggleRow} />
    return { key, disabled, normal: item(false), checked: label === undefined ? null : item(true) }
  }), [ordered, getRowKey, getRowLabel, isRowDisabled, selectOnRowClick, toggleRow])
  const eligible = useMemo(() => getRowLabel ? data.filter(item => !item.disabled).map(item => item.key) : [],
    [data, getRowLabel])
  let count = 0
  for (const key of eligible) if (selected.has(key)) count++
  const all = count > 0 && count === eligible.length
  function reorder({ id, defaultSortDirection = 'ascending' }: DataColumn<Row>) {
    const direction = order?.column !== id ? defaultSortDirection :
      order.direction === 'ascending' ? 'descending' : 'ascending'
    const next: TableSort = { column: id, direction }
    if (sort === undefined) setSort(next)
    onSortChange?.(next)
  }
  return <div className={'eu-table-frame ' + className}>
    <table className="eu-data-table" aria-label={label}>
      <thead><tr>
        {getRowLabel && <th scope="col"><Selection label="选择全部可用行" checked={all || (count ? 'mixed' : false)}
          disabled={!eligible.length} onChange={() => toggle(eligible, all)} /></th>}
        {columns.map(column => {
          const active = column.compare && order?.column === column.id ? order.direction : undefined
          return <th key={column.id} scope="col" aria-sort={active} data-align={column.align}>
            <div className="eu-cell-content" style={{ maxWidth: column.maxWidth }}>
              {column.compare ? <button type="button" className="eu-column-sort" onClick={() => reorder(column)}>
                {column.label}<span aria-hidden="true">{active && <svg width="16" height="16" viewBox="0 0 16 16"
                  fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path pathLength="1" d="M2 4h6" /><path d="M2 8h4" /><path pathLength="1" d="M2 12h6" />
                  <path d="M11.5 3.5v9" />
                  <g><path d="M11.5 12.5 9 10" /><path d="M11.5 12.5 14 10" /></g>
                </svg>}</span>
              </button> : column.label}
            </div>
          </th>
        })}
      </tr></thead>
      <tbody ref={body}>
        {data.map(({ key, normal, checked }) => checked && selected.has(key) ? checked : normal)}
        {!data.length && <tr><td className="eu-table-empty" colSpan={columns.length + Number(!!getRowLabel)}>{emptyContent}</td></tr>}
      </tbody>
    </table>
  </div>
}
