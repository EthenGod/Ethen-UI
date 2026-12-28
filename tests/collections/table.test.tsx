import { useLayoutEffect, useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { DataTable, type DataColumn } from '../../src/index.js'
import { GlassDataTable } from '../../src/glass/index.js'

const records = [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }]
type RecordRow = typeof records[number]
const columns: DataColumn<RecordRow>[] = [
  { id: 'key', label: '影集', render: row => row.id },
  { id: 'count', label: '张数', render: row => row.n, compare: (a, b) => a.n - b.n },
]
const props = { label: '影集列表', columns, rows: records, getRowKey: (row: RecordRow) => row.id }

for (const [name, Table] of [
  ['default', DataTable],
  ['glass', GlassDataTable],
] as const) describe(name + ' table', () => {
  it('defaults quantity alignment and direction without guessing from the displayed text', () => {
    const quantity: DataColumn<RecordRow> = { ...columns[1], isQuantity: true, render: row => row.n + ' 张' }
    const id: DataColumn<RecordRow> = { id: 'id', label: '编号', render: row => row.n }
    const { container, rerender } = render(<Table {...props} columns={[id, quantity]} defaultSort={{ column: 'count' }} />)
    for (const row of container.querySelectorAll('tr')) {
      expect(row.cells[0]).not.toHaveAttribute('data-align')
      expect(row.cells[1]).toHaveAttribute('data-align', 'end')
    }
    expect(container.querySelector('th[aria-sort="descending"]')).toHaveTextContent('张数')
    expect(container.querySelector('tbody tr td:last-child')).toHaveTextContent('2 张')
    const custom = { ...quantity, align: 'center', defaultSortDirection: 'ascending' } as const
    rerender(<Table key="custom" {...props} columns={[{ ...id, isQuantity: true }, custom]} />)
    expect(screen.queryByRole('button', { name: '编号' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '张数' }))
    expect(container.querySelector('th[aria-sort="ascending"]')).toHaveAttribute('data-align', 'center')
    expect(container.querySelector('tbody tr td:last-child')).toHaveTextContent('1 张')
  })

  it('resolves a late sort column once and keeps the user’s order and checks across batches', () => {
    const counted = { ...columns[1], isQuantity: true }
    const initial = { ...props, defaultSort: { column: 'count' }, getRowLabel: props.getRowKey, onSortChange: vi.fn() }
    const { container, rerender } = render(<Table {...initial} columns={[columns[0]]} />)
    fireEvent.click(screen.getByLabelText('选择b'))
    rerender(<Table {...initial} columns={[columns[0], counted]} />)
    const active = () => container.querySelector('th[aria-sort]')
    expect(active()).toHaveAttribute('aria-sort', 'descending')
    expect(initial.onSortChange).not.toHaveBeenCalled()
    rerender(<Table {...initial} columns={columns} />)
    expect(active()).toHaveAttribute('aria-sort', 'descending')
    fireEvent.click(screen.getByRole('button', { name: '张数' }))
    const batch = [...records, { id: 'd', n: 0 }]
    rerender(<Table {...initial} rows={batch} columns={[columns[0], counted]} />)
    expect(active()).toHaveAttribute('aria-sort', 'ascending')
    expect(container.querySelector('tbody tr')).toHaveTextContent('d0')
    expect(screen.getByLabelText('选择b')).toBeChecked()
    expect(initial.onSortChange).toHaveBeenCalledTimes(1)
  })

  it('uses a column’s starting direction on entry, toggles it and respects an explicit table direction', () => {
    const sortable: DataColumn<RecordRow>[] = [
      { ...columns[0], compare: (a, b) => a.id.localeCompare(b.id) },
      { ...columns[1], defaultSortDirection: 'descending' },
    ]
    const changed = vi.fn()
    const { container, rerender } = render(<Table {...props} columns={sortable}
      defaultSort={{ column: 'count' }} onSortChange={changed} />)
    const active = () => container.querySelector('th[aria-sort]')
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    expect(active()).toHaveAttribute('aria-sort', 'descending')
    click('张数')
    expect(active()).toHaveAttribute('aria-sort', 'ascending')
    click('影集')
    expect(changed).toHaveBeenLastCalledWith({ column: 'key', direction: 'ascending' })
    click('张数')
    expect(changed).toHaveBeenLastCalledWith({ column: 'count', direction: 'descending' })
    rerender(<Table key="explicit" {...props} columns={sortable} defaultSort={{ column: 'count', direction: 'ascending' }} />)
    expect(active()).toHaveAttribute('aria-sort', 'ascending')
    rerender(<Table key="explicit" {...props} columns={sortable} sort={null} />)
    expect(active()).toBeNull()
  })

  it('keeps each line limit and alignment on both the heading and its values', () => {
    const { container } = render(<Table {...props} columns={[
      { ...columns[0], maxWidth: '18ch', align: 'center' },
      { ...columns[1], maxWidth: 90, align: 'end' },
    ]} />)
    const rows = container.querySelectorAll('tr')
    expect(rows).toHaveLength(records.length + 1)
    for (const row of rows) {
      expect(Array.from(row.cells, cell => [
        cell.dataset.align, cell.querySelector<HTMLElement>('.eu-cell-content')?.style.maxWidth,
      ])).toEqual([['center', '18ch'], ['end', '90px']])
    }
  })

  it('sorts stably without changing source data or making display columns interactive', () => {
    const { container } = render(<Table {...props} />)
    const order = () => Array.from(container.querySelectorAll('tbody td:first-child'), td => td.textContent)
    expect(screen.queryByRole('checkbox')).toBeNull()
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(order()).toEqual(['b', 'c', 'a'])
    expect(button.closest('th')).toHaveAttribute('aria-sort', 'ascending')
    expect(records[0].id).toBe('a')
    fireEvent.click(button)
    expect(order()).toEqual(['a', 'b', 'c'])
    expect(button.closest('th')).toHaveAttribute('aria-sort', 'descending')
  })

  it('keeps stable ties and reuses the ordering in both directions', () => {
    const compare = vi.fn((a: RecordRow, b: RecordRow) => a.n - b.n)
    const key = vi.fn(props.getRowKey)
    const view = render(<Table {...props} getRowKey={key} columns={[columns[0], { ...columns[1], compare }]}
      defaultSort={{ column: 'count' }} />)
    const order = () => Array.from(view.container.querySelectorAll('tbody tr'), row => row.firstElementChild?.textContent)
    const heading = screen.getByRole('button', { name: '张数' })
    expect(order()).toEqual(['b', 'c', 'a'])
    compare.mockClear()
    key.mockClear()
    fireEvent.click(heading)
    expect(order()).toEqual(['a', 'b', 'c'])
    fireEvent.click(heading)
    expect(order()).toEqual(['b', 'c', 'a'])
    expect(compare).not.toHaveBeenCalled()
    expect(key).not.toHaveBeenCalled()
  })

  it('does not transfer a held Space to another control or cancel the consumer’s own keys', () => {
    render(<Table {...props} getRowLabel={props.getRowKey}
      columns={[columns[1], { id: 'note', label: '备注', render: row => <input aria-label={'备注' + row.id} /> }]} />)
    const check = screen.getByRole('checkbox', { name: '选择a' })
    const sort = screen.getByRole('button', { name: '张数' })
    const note = screen.getByRole('textbox', { name: '备注a' })
    const space = { key: ' ', code: 'Space' }
    fireEvent.keyDown(check, space)
    fireEvent.keyDown(sort, { ...space, repeat: true })
    expect(fireEvent.keyUp(sort, space)).toBe(false)
    fireEvent.keyDown(sort, space)
    expect(fireEvent.keyUp(sort, space)).toBe(true)
    fireEvent.keyDown(check, space)
    expect(fireEvent.keyUp(note, space)).toBe(true)
    fireEvent.keyDown(check, space)
    fireEvent.blur(check, { relatedTarget: document.body })
    expect(fireEvent.keyUp(sort, space)).toBe(true)
    // Space may be held outside the table when the host moves focus.
    fireEvent.focus(sort)
    expect(fireEvent.keyUp(sort, space)).toBe(false)
    // A pointer can take over with or without a keydown in this table.
    fireEvent.pointerDown(check, { button: 0 })
    expect(fireEvent.keyUp(check, space)).toBe(false)
    fireEvent.keyDown(sort, space)
    fireEvent.pointerDown(sort, { button: 0 })
    fireEvent.pointerUp(sort, { button: 0 })
    expect(fireEvent.keyUp(sort, space)).toBe(false)
    fireEvent.keyDown(check, space)
    fireEvent.pointerDown(check, { button: 2 })
    expect(fireEvent.keyUp(check, space)).toBe(true)
    fireEvent.pointerDown(note, { button: 0 })
    expect(fireEvent.keyUp(note, space)).toBe(true)
  })

  it('honors a disabled fieldset when activating a selectable table cell', () => {
    const onSelectionChange = vi.fn()
    render(<fieldset disabled><Table {...props} getRowLabel={props.getRowKey}
      selectOnRowClick onSelectionChange={onSelectionChange} /></fieldset>)
    fireEvent.click(screen.getByText('b'))
    expect(onSelectionChange).not.toHaveBeenCalled()
  })

  it('selects only available rows and preserves selections outside the current page', () => {
    const selection = vi.fn()
    render(<Table {...props} getRowLabel={props.getRowKey} isRowDisabled={row => row.id === 'a'}
      defaultSelectedKeys={['remote', 'a', 'b']} onSelectionChange={selection} />)
    const all = screen.getByLabelText('选择全部可用行')
    expect(all).toBePartiallyChecked()
    expect(screen.getByLabelText('选择a')).toBeDisabled()
    fireEvent.click(all)
    expect(selection).toHaveBeenLastCalledWith(['remote', 'a', 'b', 'c'])
    expect(all).toBeChecked()
    fireEvent.click(all)
    expect(selection).toHaveBeenLastCalledWith(['remote', 'a'])
    expect(all).not.toBeChecked()
  })

  it('retains the current key order and membership even for an edited selection array', () => {
    const keys = ['remote', 'a', 'other', 'b']
    const change = vi.fn()
    const table = () => <Table {...props} getRowLabel={props.getRowKey} selectedKeys={keys} onSelectionChange={change} />
    const view = render(table())
    keys.reverse()
    view.rerender(table())
    fireEvent.click(screen.getByLabelText('选择c'))
    expect(change).toHaveBeenLastCalledWith(['b', 'other', 'a', 'remote', 'c'])
    keys[0] = 'c'
    view.rerender(table())
    expect(screen.getByLabelText('选择b')).not.toBeChecked()
    expect(screen.getByLabelText('选择c')).toBeChecked()
    keys.push('c')
    view.rerender(table())
    fireEvent.click(screen.getByLabelText('选择a'))
    expect(change).toHaveBeenLastCalledWith(['c', 'other', 'remote'])
  })

  it('keeps the mixed header when a controlled selection is declined', () => {
    const select = vi.fn()
    render(<Table {...props} selectedKeys={['b']} getRowLabel={props.getRowKey} onSelectionChange={select} />)
    const all = screen.getByLabelText('选择全部可用行')
    fireEvent.click(all)
    expect(select).toHaveBeenCalledExactlyOnceWith(['b', 'a', 'c'])
    expect(all).toBePartiallyChecked()
    expect(screen.getByLabelText('选择a')).not.toBeChecked()
  })

  it('clears the header mixed state and keeps check marks mounted across page updates', () => {
    const table = (keys: string[]) => <Table {...props} getRowLabel={props.getRowKey} selectedKeys={keys} />
    const remote = ['1', '2', '3', '4']
    const { rerender } = render(table([...remote, 'b']))
    const all = screen.getByLabelText('选择全部可用行')
    const b = screen.getByLabelText('选择b')
    const mark = b.nextElementSibling
    expect(all).toBePartiallyChecked()
    rerender(table([...remote, 'a']))
    expect(b).not.toBeChecked()
    expect(screen.getByLabelText('选择a')).toBeChecked()
    expect(all).toBePartiallyChecked()
    rerender(table([...remote, 'a', 'b', 'c']))
    expect(all).not.toBePartiallyChecked()
    expect(all).toBeChecked()
    expect(b).toBeChecked()
    rerender(table(['b']))
    expect(all).toBePartiallyChecked()
    rerender(table(remote))
    expect(all).not.toBePartiallyChecked()
    expect(all).not.toBeChecked()
    expect(b.nextElementSibling).toBe(mark)
  })

  it('reuses a stable sort and cell content while following the latest selection handler', () => {
    const compare = vi.fn(columns[1].compare!)
    const cell = vi.fn(columns[1].render)
    const stable = { ...props, columns: [columns[0], { ...columns[1], compare, render: cell }],
      defaultSort: { column: 'count' }, getRowLabel: props.getRowKey, selectOnRowClick: true }
    const old = vi.fn(), current = vi.fn()
    const { rerender } = render(<Table {...stable} selectedKeys={[]} onSelectionChange={old} />)
    expect(compare).toHaveBeenCalled()
    expect(cell).toHaveBeenCalledTimes(records.length)
    compare.mockClear()
    cell.mockClear()
    const check = screen.getByLabelText('选择b')
    check.focus()
    rerender(<Table {...stable} selectedKeys={['b']} onSelectionChange={current} />)
    expect(check).toHaveFocus()
    expect(check).toBeChecked()
    expect(screen.getAllByRole('row')).toHaveLength(records.length + 1)
    fireEvent.click(screen.getByText('a'))
    expect(old).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith(['b', 'a'])
    expect(compare).not.toHaveBeenCalled()
    expect(cell).not.toHaveBeenCalled()
    rerender(<Table {...stable} rows={[{ id: 'a', n: 0 }, ...records.slice(1)]}
      selectedKeys={['b']} onSelectionChange={current} isRowDisabled={row => row.id === 'c'} />)
    expect(compare).toHaveBeenCalled()
    expect(screen.getByText('0').closest('tr')).toBe(document.querySelector('tbody tr'))
    expect(screen.getByLabelText('选择c')).toBeDisabled()
    fireEvent.click(screen.getByLabelText('选择b'))
    expect(current).toHaveBeenLastCalledWith([])
  })

  it('retains focus through unrelated edits but observes replacement keys and the latest callback', () => {
    const selected = ['a', 'other']
    const first = vi.fn(), current = vi.fn()
    const table = (keys: string[], onSelectionChange: typeof first) => <Table {...props}
      columns={columns.map(column => ({ ...column }))} getRowLabel={props.getRowKey}
      selectedKeys={keys} onSelectionChange={onSelectionChange} />
    const { rerender } = render(table(selected, first))
    const a = screen.getByLabelText('选择a'), b = screen.getByLabelText('选择b')
    a.focus()
    rerender(table(['other', 'a'], current))
    expect(a).toHaveFocus()
    fireEvent.click(b)
    expect(first).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith(['other', 'a', 'b'])
    rerender(table(selected, current))
    selected[0] = 'b'
    rerender(table(selected, current))
    expect(a).not.toBeChecked()
    expect(b).toBeChecked()
  })

  it('applies a changed comparator to identical cells and preserves keyed controls across a refresh', () => {
    const table = (sign: number, selectable = false) => <Table {...props}
      rows={records.map(row => ({ ...row }))} columns={[columns[0], { ...columns[1],
        compare: (a, b) => sign * (a.n - b.n) }]}
      getRowLabel={props.getRowKey} defaultSort={{ column: 'count' }} selectOnRowClick={selectable} />
    const { container, rerender } = render(table(1))
    const a = screen.getByLabelText('选择a')
    fireEvent.click(a)
    expect(container.querySelector('tbody tr')!.textContent).toBe('b1')
    rerender(table(1))
    rerender(table(-1))
    expect(container.querySelector('tbody tr')).toContainElement(a)
    expect(a).toBeChecked()
    fireEvent.click(screen.getByText('a'))
    expect(a).toBeChecked()
    rerender(table(-1, true))
    fireEvent.click(screen.getByText('a'))
    expect(a).not.toBeChecked()
  })

  it('dispatches a nested layout activation through the new selection callback', () => {
    function Activate({ active }: { active: boolean }) {
      const ref = useRef<HTMLSpanElement>(null)
      useLayoutEffect(() => {
        if (active) ref.current?.closest('tr')?.querySelector('input')?.click()
      }, [active])
      return <span ref={ref}>条目</span>
    }
    const before = vi.fn(), after = vi.fn()
    const table = (active: boolean) => <Table {...props} selectedKeys={active ? ['b'] : []}
      columns={[{ id: 'activate', label: '条目', render: row => <Activate active={active && row.id === 'a'} /> }]}
      getRowLabel={props.getRowKey} onSelectionChange={active ? after : before} />
    const { rerender } = render(table(false))
    rerender(table(true))
    expect(before).not.toHaveBeenCalled()
    expect(after).toHaveBeenCalledExactlyOnceWith(['b', 'a'])
  })

  it('updates geometry and rich controls independently when equal data is refreshed', () => {
    const before = vi.fn(), after = vi.fn()
    const detail = <button onClick={before}>查看</button>
    const action: DataColumn<RecordRow> = { id: 'detail', label: '详情', render: () => detail }
    const table = (...columns: DataColumn<RecordRow>[]) =>
      <Table {...props} rows={[{ ...records[0] }]} columns={columns} />
    const { rerender } = render(table(columns[0], action))
    const original = screen.getByText('查看')
    const aligned = { ...columns[0], align: 'end' } as const
    rerender(table(aligned, action))
    expect(screen.getByText('a').closest('td')).toHaveAttribute('data-align', 'end')
    const limited = { ...aligned, maxWidth: '7ch' }
    rerender(table(limited, action))
    expect(screen.getByText('a').style.maxWidth).toBe('7ch')
    const next = <button onClick={after}>查看</button>
    const updated = { ...action, render: () => next }
    rerender(table(limited, updated))
    expect(screen.getByText('查看')).toBe(original)
    fireEvent.click(original)
    expect(before).not.toHaveBeenCalled()
    expect(after).toHaveBeenCalledOnce()
    rerender(table(limited, { ...updated, id: 'other' }))
    expect(screen.getByText('查看')).not.toBe(original)
    rerender(table(limited))
    expect(screen.queryByText('查看')).toBeNull()
  })

  it('updates both order and displayed content when a new array reuses a changed row', () => {
    const rows = records.map(record => ({ ...record }))
    const options = { ...props, defaultSort: { column: 'count' } }
    const { container, rerender } = render(<Table {...options} rows={rows} />)
    expect(container.querySelector('tbody tr td')).toHaveTextContent('b')
    rows[0].n = 0
    rerender(<Table {...options} rows={[...rows]} />)
    expect(container.querySelector('tbody tr td')).toHaveTextContent('a')
    expect(container.querySelector('tbody tr td:last-child')).toHaveTextContent('0')
  })

  it('opts into cell clicks without double toggling or capturing embedded controls and selected text', () => {
    const select = vi.fn()
    const options = { ...props, getRowLabel: props.getRowKey, onSelectionChange: select,
      isRowDisabled: (row: RecordRow) => row.id === 'b',
      columns: [...columns, { id: 'open', label: '详情', render: (row: RecordRow) => <button>打开{row.id}</button> }] }
    const { rerender } = render(<Table {...options} />)
    const a = screen.getByText('a')
    fireEvent.click(a)
    expect(select).not.toHaveBeenCalled()
    rerender(<Table {...options} selectOnRowClick />)
    fireEvent.click(screen.getByText('b'))
    fireEvent.click(screen.getByText('打开a'))
    fireEvent.click(a, { ctrlKey: true })
    const selection = window.getSelection()!
    selection.selectAllChildren(a)
    try { fireEvent.click(a) } finally { selection.removeAllRanges() }
    expect(select).not.toHaveBeenCalled()
    fireEvent.click(a)
    expect(select).toHaveBeenCalledExactlyOnceWith(['a'])
    const checkbox = screen.getByLabelText('选择a')
    expect(checkbox).toBeChecked()
    expect(checkbox).toHaveFocus()
    fireEvent.click(checkbox.closest('label')!)
    expect(select).toHaveBeenCalledTimes(2)
    expect(checkbox).not.toBeChecked()
  })

  it('defers controlled state to the parent and handles an empty page', () => {
    const sort = vi.fn(), select = vi.fn()
    const controls = { getRowLabel: props.getRowKey, sort: null, onSortChange: sort, selectedKeys: [], onSelectionChange: select }
    const { rerender } = render(<Table {...props} {...controls} />)
    fireEvent.click(screen.getByRole('button'))
    expect(sort).toHaveBeenCalledWith({ column: 'count', direction: 'ascending' })
    expect(screen.getByText('张数').closest('th')).not.toHaveAttribute('aria-sort')
    fireEvent.click(screen.getByLabelText('选择b'))
    expect(select).toHaveBeenCalledWith(['b'])
    expect(screen.getByLabelText('选择b')).not.toBeChecked()
    rerender(<Table {...props} {...controls} rows={[]} emptyContent="暂无影集" />)
    expect(screen.getByLabelText('选择全部可用行')).toBeDisabled()
    expect(screen.getByText('暂无影集')).toHaveAttribute('colspan', '3')
  })
})
