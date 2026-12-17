'use client'

import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUpDown, Check, Minus } from 'lucide-react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

export interface DataColumn<Row> {
  id: string
  label: string
  render: (row: Row) => ReactNode
  /** Omit for columns that must retain their input order. */
  compare?: (a: Row, b: Row) => number
  align?: 'start' | 'end' | 'center'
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
  defaultSort?: TableSort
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
      ref={el => { if (el) el.indeterminate = checked === 'mixed' }} onChange={onChange} />
    <span aria-hidden="true">{checked === 'mixed' ? <Minus size={13} /> : <Check size={13} />}</span>
  </label>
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
      for (const animation of current.values()) animation.cancel()
      current.clear()
    }
    if (reduced || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      stop()
      previous.current.clear()
      return
    }
    const section = body.current!
    const rows = Array.from(section.rows)
    const positions = new Map(rows.map(row => [row, row.offsetTop]))
    if (changed && rows.length) {
      // A long table can reorder thousands of rows. Only animate destinations
      // in or just beyond the viewport, and avoid flying through multiple screens.
      const origin = section.getBoundingClientRect().top - positions.get(rows[0])!
      const height = window.innerHeight
      const moves = rows.map(row => {
        const before = previous.current.get(row)
        const top = positions.get(row)!
        const y = origin + top
        if (before == null || y > height + 44 || y + row.offsetHeight < -44) return 0
        const transform = current.has(row) ? getComputedStyle(row).transform : 'none'
        const offset = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42
        const delta = before + offset - top
        return Math.abs(delta) > height ? Math.sign(delta) * row.offsetHeight : delta
      })
      stop()
      rows.forEach((row, i) => {
        if (!moves[i] || !row.animate) return
        const move = row.animate([{ transform: 'translateY(' + moves[i] + 'px)' }, { transform: 'none' }],
          { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' })
        current.set(row, move)
        move.onfinish = () => { if (current.get(row) === move) current.delete(row) }
      })
    }
    previous.current = positions
  }, [sort?.column, sort?.direction, data, reduced])
  return body
}

export function DataTable<Row>({ label, rows, columns, getRowKey, sort, defaultSort, onSortChange,
  getRowLabel, selectOnRowClick = false, selectedKeys, defaultSelectedKeys, onSelectionChange, isRowDisabled,
  emptyContent = '暂无数据', className = '' }: DataTableProps<Row>) {
  const [localSort, setSort] = useState<TableSort | null>(defaultSort ?? null)
  const [localKeys, setKeys] = useState<readonly string[]>(defaultSelectedKeys ?? [])
  const order = sort === undefined ? localSort : sort
  const compare = columns.find(col => col.id === order?.column)?.compare
  const body = useRowMotion(compare ? order : null, rows)
  const data = rows.map(row => ({ row, key: getRowKey(row), disabled: !!isRowDisabled?.(row) }))
  if (compare && order) {
    const direction = order.direction === 'ascending' ? 1 : -1
    data.sort((a, b) => direction * compare(a.row, b.row))
  }
  const selected = new Set(selectedKeys ?? localKeys)
  const eligible = getRowLabel ? data.filter(item => !item.disabled).map(item => item.key) : []
  const count = eligible.filter(key => selected.has(key)).length
  const all = count > 0 && count === eligible.length
  function toggle(keys: string[], remove: boolean) {
    const next = new Set(selected)
    for (const key of keys) remove ? next.delete(key) : next.add(key)
    const values = [...next]
    if (selectedKeys === undefined) setKeys(values)
    onSelectionChange?.(values)
  }
  function reorder(column: string) {
    const next: TableSort = { column, direction: order?.column === column && order.direction === 'ascending' ? 'descending' : 'ascending' }
    if (sort === undefined) setSort(next)
    onSortChange?.(next)
  }
  function selectRow(event: React.MouseEvent<HTMLTableRowElement>, key: string) {
    const target = event.target as Element
    const control = target.closest('a,button,label,input,select,textarea,summary,[contenteditable],[tabindex],[role]')
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      target.closest('tr') !== event.currentTarget ||
      (control && event.currentTarget.contains(control)) ||
      target.ownerDocument.getSelection()?.isCollapsed === false) return
    toggle([key], selected.has(key))
  }
  return <div className={'eu-table-frame ' + className}>
    <table className="eu-data-table" aria-label={label}>
      <thead><tr>
        {getRowLabel && <th scope="col"><Selection label="选择全部可用行" checked={all || (count ? 'mixed' : false)}
          disabled={!eligible.length} onChange={() => toggle(eligible, all)} /></th>}
        {columns.map(column => {
          const active = column.compare && order?.column === column.id ? order.direction : undefined
          return <th key={column.id} scope="col" aria-sort={active} data-align={column.align}>
            {column.compare ? <button type="button" className="eu-column-sort" onClick={() => reorder(column.id)}>
              {column.label}{active ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUpDown size={14} aria-hidden="true" />}
            </button> : column.label}
          </th>
        })}
      </tr></thead>
      <tbody ref={body}>
        {data.map(({ row, key, disabled }) => <tr key={key}
          data-selected={!!getRowLabel && selected.has(key) || undefined}
          data-selectable={!!getRowLabel && selectOnRowClick && !disabled || undefined}
          onClick={getRowLabel && selectOnRowClick && !disabled ? event => selectRow(event, key) : undefined}>
          {getRowLabel && <td><Selection label={'选择' + getRowLabel(row)} checked={selected.has(key)}
            disabled={disabled} onChange={() => toggle([key], selected.has(key))} /></td>}
          {columns.map(column => <td key={column.id} data-align={column.align}>{column.render(row)}</td>)}
        </tr>)}
        {!data.length && <tr><td className="eu-table-empty" colSpan={columns.length + Number(!!getRowLabel)}>{emptyContent}</td></tr>}
      </tbody>
    </table>
  </div>
}
