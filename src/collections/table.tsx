'use client'

import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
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
      ref={el => { if (el) el.indeterminate = checked === 'mixed' }} onChange={onChange} />
    <span aria-hidden="true"><Check size={13} /></span>
  </label>
}

// A sort changes DOM order immediately for AT. Animate only the visual displacement
// of surviving rows, restoring interrupted moves from the currently painted position.
function useRowMotion(sort: TableSort | null, data: readonly unknown[]) {
  const body = useRef<HTMLTableSectionElement>(null)
  const reduced = useContext(ThemeMotionContext)
  const previous = useRef(new Map<HTMLTableRowElement, number>())
  const animations = useRef(new Map<HTMLTableRowElement, { move: Animation; source: number }>())
  const last = useRef(sort)
  useLayoutEffect(() => {
    const changed = last.current?.column !== sort?.column || last.current?.direction !== sort?.direction
    last.current = sort
    const current = animations.current
    const stop = () => {
      for (const { move } of current.values()) move.cancel()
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
      // A long table can reorder thousands of rows. Only animate destinations
      // in or just beyond the viewport, and avoid flying through multiple screens.
      const first = positions.get(rows[0])!
      const origin = section.getBoundingClientRect().top - first
      const height = window.innerHeight
      const departures = new Map<number, number>()
      const moves = rows.map(row => {
        const before = previous.current.get(row)
        const top = positions.get(row)!
        const y = origin + top
        if (before == null || y > height + 44 || y + row.offsetHeight < -44) return null
        const running = current.get(row)
        const style = running ? getComputedStyle(row) : null
        const offset = style && style.transform !== 'none' ? new DOMMatrixReadOnly(style.transform).m42 : 0
        const painted = before + offset
        // During an interrupted sort, the row may still occupy its source slot
        // even though the DOM and the accessibility tree already moved.
        const source = running && Math.abs(painted - running.source) < Math.abs(offset) ? running.source : before
        const delta = painted - top
        const opacity = style ? Number(style.opacity) : 1
        if (Math.abs(delta) < .5 && opacity === 1) return null
        // Stagger adjacent swaps together. Reverse sorting must not stack all
        // labels at the midpoint, or fade all the rows out in the same frame.
        const delay = source === top || opacity === 0 ? 0 : Math.min(60, Math.max(0, Math.min(source, top) - first))
        departures.set(source, delay)
        if (Math.abs(delta) > height) return { delta: Math.sign(delta) * 5, opacity: 0, delay, source: top }
        return { delta, opacity, delay, source }
      })
      stop()
      rows.forEach((row, i) => {
        const motion = moves[i]
        if (!motion || !row.animate) return
        const { delta, opacity, delay } = motion
        // A three-way reorder can have different departure times. Start
        // revealing the destination only after its old occupant has left.
        const wait = Math.max(0, (departures.get(positions.get(row)!) ?? 0) - delay)
        const duration = 165 + delay + wait
        const translate = (y: number) => 'translateY(' + y + 'px)'
        const step = Math.sign(delta) * 5
        const from = { transform: translate(delta), opacity }
        const to = { transform: 'none', opacity: 1, offset: 1 }
        const frames: Keyframe[] = [from]
        if (Math.abs(delta) >= 20) {
          // Finish revealing a delayed row instead of freezing it mid-fade.
          if (delay) frames.push({ transform: from.transform, opacity: 1, offset: delay / duration })
          frames.push(
            { transform: translate(delta - step), opacity: 0, offset: (63 + delay) / duration },
            { transform: translate(step), opacity: 0, offset: (69 + delay + wait) / duration, easing: 'ease-out' },
          )
        }
        frames.push(to)
        const move = row.animate(frames, { duration })
        current.set(row, { move, source: motion.source })
        move.onfinish = () => { if (current.get(row)?.move === move) current.delete(row) }
      })
    }
    previous.current = positions
  }, [sort?.column, sort?.direction, data, reduced])
  return body
}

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
  function reorder({ id, defaultSortDirection = 'ascending' }: DataColumn<Row>) {
    const direction = order?.column !== id ? defaultSortDirection :
      order.direction === 'ascending' ? 'descending' : 'ascending'
    const next: TableSort = { column: id, direction }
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
    event.currentTarget.querySelector<HTMLInputElement>('.eu-row-check input')?.focus({ preventScroll: true })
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
            {column.compare ? <button type="button" className="eu-column-sort" onClick={() => reorder(column)}>
              {column.label}<span aria-hidden="true">{active && <svg width="16" height="16" viewBox="0 0 16 16"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 3.5h6M2 7.5h4M2 11.5h2M11.5 3v10m-3-3 3 3 3-3" />
              </svg>}</span>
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
