'use client'

import { useEffectEvent } from '@react-aria/utils'
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { TableBody } from './table-motion.js'
import { releaseDetachedTransitions } from '../lib/detached-transitions.js'
import { useStaticMotion } from '../lib/theme-motion.js'

export interface DataColumn<Row> {
  id: string
  label: string
  render: (row: Row) => ReactNode
  /** Omit for columns that must retain their input order. */
  compare?: (a: Row, b: Row) => number
  /** Direction when activating this column, including after sorting another column. */
  defaultSortDirection?: TableSort['direction']
  /** Quantities align to the end and start descending when sortable. IDs stay unmarked. */
  isQuantity?: boolean
  align?: 'start' | 'end' | 'center'
  /** Maximum line width for the heading and content, excluding cell padding. Numbers are CSS pixels. */
  maxWidth?: CSSProperties['maxWidth']
}
export interface TableSort {
  column: string
  direction: 'ascending' | 'descending'
}
type InitialSort = { column: string; direction?: TableSort['direction'] }

export interface DataTableProps<Row> {
  label: string
  rows: readonly Row[]
  columns: readonly DataColumn<Row>[]
  getRowKey: (row: Row) => string
  sort?: TableSort | null
  defaultSort?: InitialSort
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

function columnAlignment<Row>(column: DataColumn<Row>) {
  return column.align ?? (column.isQuantity ? 'end' : undefined)
}

function initialDirection<Row>(column: DataColumn<Row>) {
  return column.defaultSortDirection ?? (column.isQuantity ? 'descending' : 'ascending')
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

type CellValue = Pick<DataColumn<unknown>, 'id' | 'align' | 'maxWidth'> & {
  content: ReactNode
}

function renderCell({ id, align, maxWidth, content }: CellValue) {
  // Native cells wrap plain text directly. Rich or constrained content
  // needs a stable inner box, including during a sort.
  if (maxWidth == null && (typeof content === 'string' || typeof content === 'number')) {
    return <td key={id} data-align={align} className="eu-cell-content" data-eu-selectable="">{content}</td>
  }
  return <td key={id} data-align={align}>
    <div className="eu-cell-content" data-eu-selectable="" style={{ maxWidth }}>{content}</div>
  </td>
}

type RowProps = {
  cells: CellValue[]
  rowKey: string
  label?: string
  selected: boolean
  disabled: boolean
  selectOnRowClick: boolean
  onToggle: (key: string) => void
}

// A controlled selection can arrive with a fresh row or column array.
// Compare the new render results, never mutable source records or labels
// alone. A new React element must commit even if its text looks identical.
function equalRow(a: RowProps, b: RowProps) {
  if (a.rowKey !== b.rowKey || a.label !== b.label || a.selected !== b.selected ||
      a.disabled !== b.disabled || a.selectOnRowClick !== b.selectOnRowClick || a.onToggle !== b.onToggle) return false
  return a.cells === b.cells || (a.cells.length === b.cells.length && a.cells.every((cell, i) => {
    const next = b.cells[i]
    return cell.id === next.id && cell.align === next.align && cell.maxWidth === next.maxWidth &&
      Object.is(cell.content, next.content)
  }))
}

type TableLayout = {
  className: string
  headings: readonly { label: string; sortable: boolean }[]
  data: readonly { normal: ReactElement<RowProps> }[]
}

// Screen-distance hints are safe when a parent has recreated the same
// rows and headings. Include disabled rows, which still take up space.
function sameLayout(a: TableLayout, b: TableLayout) {
  if (a.className !== b.className || a.data.length !== b.data.length || a.headings.length !== b.headings.length) return false
  return a.headings.every((col, i) => col.label === b.headings[i].label && col.sortable === b.headings[i].sortable) &&
    (a.data === b.data || a.data.every(({ normal }, i) => equalRow(normal.props, b.data[i].normal.props)))
}

const DataRow = memo(function DataRow({ cells, rowKey, label, selected, disabled, selectOnRowClick, onToggle }: RowProps) {
  const content = useMemo(() => cells.map(renderCell), [cells])
  const clickable = label !== undefined && selectOnRowClick && !disabled
  function selectRow(event: React.MouseEvent<HTMLTableRowElement>) {
    const target = event.target as Element
    const control = target.closest('a,button,label,input,select,textarea,summary,[contenteditable],[tabindex],[role]')
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      target.closest('tr') !== event.currentTarget ||
      (control && event.currentTarget.contains(control)) ||
      target.ownerDocument.getSelection()?.isCollapsed === false) return
    const input = event.currentTarget.querySelector<HTMLInputElement>('.eu-row-check input')
    if (!input || input.matches(':disabled')) return
    input.focus({ preventScroll: true })
    onToggle(rowKey)
  }
  return <tr data-selected={selected || undefined} data-selectable={clickable || undefined}
    onClick={clickable ? selectRow : undefined}>
    {label !== undefined && <td className="eu-check-cell"><Selection label={'选择' + label} checked={selected}
      disabled={disabled} onChange={() => onToggle(rowKey)} /></td>}
    {content}
  </tr>
}, equalRow)

export function DataTable<Row>({ label, rows, columns, getRowKey, sort, defaultSort, onSortChange,
  getRowLabel, selectOnRowClick = false, selectedKeys, defaultSelectedKeys, onSelectionChange, isRowDisabled,
  emptyContent = '暂无数据', className = '' }: DataTableProps<Row>) {
  const [localSort, setSort] = useState<InitialSort | null>(() => {
    if (!defaultSort) return null
    const { column, direction } = defaultSort
    const initial = columns.find(col => col.id === column)
    return { column, direction: direction ?? (initial?.compare ? initialDirection(initial) : undefined) }
  })
  const [localKeys, setKeys] = useState<readonly string[]>(defaultSelectedKeys ?? [])
  const order = sort === undefined ? localSort : sort
  const sortColumn = columns.find(col => col.id === order?.column)
  // A column can arrive after the first rows. Resolve its initial direction
  // once, before committing that order. A user's choice always wins.
  if (sort === undefined && order && !order.direction && sortColumn?.compare) {
    setSort({ column: order.column, direction: initialDirection(sortColumn) })
  }
  const compare = sortColumn?.compare
  const direction = order?.direction === 'descending' ? -1 : 1
  // Cache cells for this input array, not by row identity. A refreshed
  // array can carry updated objects, even when the keys have not changed.
  const records = useMemo(() => rows.map(row => ({
    row,
    cells: columns.map(column => ({
      id: column.id, align: columnAlignment(column), maxWidth: column.maxWidth, content: column.render(row),
    })),
  })), [rows, columns])
  // Cache the permutation separately from the rendered cells. Reverse groups,
  // never records within a tie. Source indices also keep the consumer's keys,
  // disabled flags and both selection variants stable across sorting.
  const indices = useMemo(() => {
    if (!compare) return null
    const ascending = rows.map((_, i) => i).sort((a, b) => compare(rows[a], rows[b]))
    const descending: number[] = []
    for (let end = ascending.length; end > 0;) {
      let start = end - 1
      while (start > 0 && !compare(rows[ascending[start - 1]], rows[ascending[start]])) start--
      for (let i = start; i < end; i++) descending.push(ascending[i])
      end = start
    }
    return { ascending, descending }
  }, [rows, compare])
  const reduced = useStaticMotion()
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
  const toggleRow = useEffectEvent((key: string) => toggle([key], selected.has(key)))
  // Reuse unchanged row elements across selection changes. Both variants
  // share the same cells and key, so only one subtree is ever mounted.
  const entries = useMemo(() => records.map(({ row, cells }) => {
    const key = getRowKey(row)
    const label = getRowLabel?.(row)
    const disabled = !!isRowDisabled?.(row)
    const item = (checked: boolean) => <DataRow key={key} rowKey={key} cells={cells}
      label={label} disabled={disabled} selected={checked}
      selectOnRowClick={selectOnRowClick} onToggle={toggleRow} />
    return { key, disabled, normal: item(false), checked: label === undefined ? null : item(true) }
  }), [records, getRowKey, getRowLabel, isRowDisabled, selectOnRowClick, toggleRow])
  // A page can be replaced mid-check. Prune once per changed row set,
  // never per checkbox or ordinary sort.
  useLayoutEffect(() => releaseDetachedTransitions, [entries])
  const data = useMemo(() => {
    const order = direction === 1 ? indices?.ascending : indices?.descending
    return order ? order.map(i => entries[i]) : entries
  }, [direction, indices, entries])
  // Keep heading values rather than references to consumer-owned columns.
  const headings = columns.map(({ label, compare }) => ({ label, sortable: !!compare }))
  const eligible = useMemo(() => getRowLabel ? data.filter(item => !item.disabled).map(item => item.key) : [],
    [data, getRowLabel])
  let count = 0
  for (const key of eligible) if (selected.has(key)) count++
  const all = count > 0 && count === eligible.length
  function reorder(column: DataColumn<Row>) {
    const { id } = column
    const direction = order?.column !== id ? initialDirection(column) :
      order.direction === 'ascending' ? 'descending' : 'ascending'
    const next: TableSort = { column: id, direction }
    if (sort === undefined) setSort(next)
    onSortChange?.(next)
  }
  // Entering the table or pressing with the pointer can interrupt Space
  // held elsewhere, even if the pointer reaches the original control.
  // Some browsers synthesize a click on keyup even after pointerup.
  const spaceOwner = useRef<EventTarget | 'interrupted' | null>(null)
  function interruptSpace() { spaceOwner.current = 'interrupted' }
  function handleSpace(event: React.KeyboardEvent<HTMLTableElement>) {
    if (event.key !== ' ' || event.repeat) return
    const target = event.target as Element
    if (target.closest('table') !== event.currentTarget) return
    if (event.type === 'keydown') spaceOwner.current = target
    else {
      if (spaceOwner.current && spaceOwner.current !== target && target.matches('.eu-row-check input,.eu-column-sort')) {
        event.preventDefault()
      }
      spaceOwner.current = null
    }
  }
  return <div className={'eu-table-frame ' + className}>
    <table className="eu-data-table" aria-label={label} data-sortable={headings.some(col => col.sortable) || undefined}
      onKeyDown={handleSpace} onKeyUp={handleSpace}
      onFocus={interruptSpace}
      onPointerDown={event => { if (event.button === 0) interruptSpace() }}
      onBlur={event => {
        if (!event.relatedTarget?.nodeType || !event.currentTarget.contains(event.relatedTarget)) spaceOwner.current = null
      }}>
      <thead><tr>
        {getRowLabel && <th scope="col" className="eu-check-cell"><Selection label="选择全部可用行" checked={all || (count ? 'mixed' : false)}
          disabled={!eligible.length} onChange={() => toggle(eligible, all)} /></th>}
        {columns.map(column => {
          const active = column.compare && order?.column === column.id ? order.direction : undefined
          return <th key={column.id} scope="col" aria-sort={active} data-align={columnAlignment(column)}>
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
      <TableBody reduced={reduced} layout={{ className, headings, data }} sameLayout={sameLayout} selectedCount={count}
        column={compare ? order?.column : undefined} direction={compare ? order?.direction : undefined}>
        {data.map(({ key, normal, checked }) => checked && selected.has(key) ? checked : normal)}
        {!data.length && <tr><td className="eu-table-empty" colSpan={columns.length + Number(!!getRowLabel)}>{emptyContent}</td></tr>}
      </TableBody>
    </table>
  </div>
}
