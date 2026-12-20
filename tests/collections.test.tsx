import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createPortal } from 'react-dom'
import userEvent from '@testing-library/user-event'
import { ActionMenu, Button, ContextMenu, DataTable, Calendar, DatePicker, type DataColumn } from '../src/index.js'
import { GlassActionMenu, GlassButton, GlassContextMenu, GlassDataTable, GlassCalendar, GlassDatePicker } from '../src/glass/index.js'

const records = [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }]
type RecordRow = typeof records[number]
const columns: DataColumn<RecordRow>[] = [
  { id: 'key', label: '影集', render: row => row.id },
  { id: 'count', label: '张数', render: row => row.n, compare: (a, b) => a.n - b.n },
]
const props = { label: '影集列表', columns, rows: records, getRowKey: (row: RecordRow) => row.id }
const actions = [{ id: 'edit', label: '编辑', isDisabled: true }, { id: 'save', label: '保存' }]

for (const [name, Menu, Trigger, Context, Table, Month, Picker] of [
  ['default', ActionMenu, Button, ContextMenu, DataTable, Calendar, DatePicker],
  ['glass', GlassActionMenu, GlassButton, GlassContextMenu, GlassDataTable, GlassCalendar, GlassDatePicker],
] as const) describe(name + ' collections', () => {
  it('skips disabled commands and submits just once', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    screen.getByRole('button').focus()
    await user.keyboard('{ArrowDown}')
    const save = await screen.findByRole('menuitem', { name: '保存' })
    await waitFor(() => expect(save).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
    await waitFor(() => expect(screen.getByRole('button')).toHaveFocus())
  })

  it.each([0, 1])('does not activate a command after a window exit with buttons=%i', async buttons => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    const pointer = { isPrimary: true, pointerType: 'mouse', pointerId: 1, buttons: 1, clientY: 12 }
    fireEvent.pointerMove(item, pointer)
    expect(item).toHaveAttribute('data-held')
    fireEvent.pointerMove(document, { ...pointer, buttons, clientY: -86 })
    fireEvent.pointerMove(item, pointer)
    expect(item).not.toHaveAttribute('data-held')
    fireEvent.pointerUp(item, { ...pointer, buttons: 0 })
    expect(choose).not.toHaveBeenCalled()
  })

  it.each(['blur', 'cancel', 'right click'])('allows a fresh virtual click after %s without a new pointerdown', async reason => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    const pointer = { isPrimary: true, pointerId: 1, pointerType: 'mouse' }
    if (reason === 'blur') fireEvent.blur(window)
    else if (reason === 'cancel') fireEvent.pointerCancel(item, pointer)
    else {
      fireEvent.pointerDown(item, { ...pointer, button: 2, buttons: 2 })
      fireEvent.pointerUp(item, { ...pointer, button: 2, buttons: 0 })
    }
    fireEvent.click(item, { detail: 0 })
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
  })

  it('restores command activation on a fresh press after a cancelled drag', async () => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    fireEvent.pointerCancel(item, { isPrimary: true, pointerId: 1, pointerType: 'mouse' })
    await userEvent.click(item)
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
  })

  it('preserves editing menus inside context targets', () => {
    render(<Context label="操作" items={actions} onAction={vi.fn()}><input aria-label="名称" /></Context>)
    expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('leaves unrelated portals outside the context target alone', () => {
    render(<Context label="操作" items={actions} onAction={vi.fn()}>
      {createPortal(<button type="button">其他浮层</button>, document.body)}
    </Context>)
    expect(fireEvent.contextMenu(screen.getByRole('button', { name: '其他浮层' }))).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('keeps the context anchor on the scrolled and scaled target after a second right click in the menu', async () => {
    const { container } = render(<Context label="操作" items={actions} onAction={vi.fn()}>正文</Context>)
    const target = screen.getByRole('group', { name: '操作' })
    // A 200×100 scrollport with a two-pixel border, painted at 1.5×.
    Object.defineProperties(target, {
      offsetWidth: { value: 204 }, offsetHeight: { value: 104 },
      clientWidth: { value: 200 }, clientHeight: { value: 100 },
      clientLeft: { value: 2 }, clientTop: { value: 2 },
      scrollLeft: { value: 40 }, scrollTop: { value: 80 },
    })
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, 18, 306, 156))
    fireEvent.contextMenu(target, { clientX: 90, clientY: 54 })
    const anchor = container.querySelector('.eu-context-point')
    expect(anchor).toHaveStyle({ left: '90px', top: '102px' })
    const save = await screen.findByRole('menuitem', { name: '保存' })
    expect(fireEvent.contextMenu(save, { clientX: 112, clientY: 106 })).toBe(false)
    expect(anchor).toHaveStyle({ left: '90px', top: '102px' })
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

  it('keeps the mixed header when a controlled selection is declined', () => {
    const select = vi.fn()
    render(<Table {...props} selectedKeys={['b']} getRowLabel={props.getRowKey} onSelectionChange={select} />)
    const all = screen.getByLabelText('选择全部可用行')
    fireEvent.click(all)
    expect(select).toHaveBeenCalledExactlyOnceWith(['b', 'a', 'c'])
    expect(all).toBePartiallyChecked()
    expect(screen.getByLabelText('选择a')).not.toBeChecked()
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

  it('respects unavailable dates and both bounds across leap day', async () => {
    const choose = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Month label="月历" defaultValue="2024-02-28" onChange={choose}
      minValue="2024-02-25" maxValue="2024-02-29" isDateUnavailable={date => date === '2024-02-27'} />)
    const days = Array.from(container.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])'))
    expect(days).toHaveLength(29)
    expect(days[23]).toHaveAttribute('data-disabled')
    expect(days[26]).toHaveAttribute('data-unavailable')
    await user.click(days[26])
    expect(choose).not.toHaveBeenCalled()
    await user.click(days[28])
    expect(choose).toHaveBeenCalledExactlyOnceWith('2024-02-29')
    expect(container.querySelector('.eu-month-header button:last-child')).toBeDisabled()
  })

  it('keeps the hidden day grid idle while paging years and refreshes it for the chosen month', () => {
    const unavailable = vi.fn((date: string) => date === '2027-02-03')
    const { container } = render(<Month label="月历" defaultValue="2026-01-19" isDateUnavailable={unavailable} />)
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    unavailable.mockClear()
    fireEvent.click(screen.getByRole('button', { name: '下一年' }))
    expect(unavailable).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '2月' }))
    expect(unavailable).toHaveBeenCalledWith('2027-02-03')
    expect(container.querySelector('.eu-day[data-unavailable]')).toHaveTextContent('3')
  })

  it('browses months without committing and limits the year view to the available range', async () => {
    const choose = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Month label="月历" defaultValue="2024-01-31" onChange={choose}
      minValue="2024-01-10" maxValue="2024-03-15" />)
    await user.click(screen.getByRole('button', { name: '2024年1月' }))
    expect(screen.getByRole('button', { name: '上一年' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '下一年' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '3月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '4月' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '2月' }))
    expect(choose).not.toHaveBeenCalled()
    const last = container.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])')[28]
    expect(last).toHaveTextContent('29')
    await user.click(last)
    expect(choose).toHaveBeenCalledExactlyOnceWith('2024-02-29')
  })

  it('disables the open month grid immediately and honors updated bounds when re-enabled', () => {
    const month = (disabled: boolean, max = '2026-12-31') =>
      <Month label="月历" defaultValue="2026-01-12" isDisabled={disabled} maxValue={max} />
    const { container, rerender } = render(month(false))
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    rerender(month(true))
    expect(container.querySelectorAll('.eu-month-options button:disabled')).toHaveLength(12)
    rerender(month(false, '2026-03-19'))
    expect(screen.getByRole('button', { name: '3月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '4月' })).toBeDisabled()
  })

  it('keeps keyboard focus in range when a year arrow or month becomes disabled', async () => {
    const change = vi.fn()
    const view = (min: string, max: string) => <>
      <Month label="月历" defaultValue="2026-06-19" minValue={min} maxValue={max} onChange={change} />
      <button type="button">外部</button>
    </>
    const { rerender } = render(view('2025-10-01', '2027-03-31'))
    const button = (name: string) => screen.getByRole('button', { name })
    button('2026年6月').focus()
    await userEvent.keyboard('{Enter}')
    expect(button('6月')).toHaveFocus()
    button('下一年').focus()
    await userEvent.keyboard('{Enter}')
    expect(button('下一年')).toBeDisabled()
    expect(button('3月')).toHaveFocus()

    rerender(view('2026-05-08', '2026-07-22'))
    expect(button('5月')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(button('2026年6月')).toHaveFocus()
    await userEvent.keyboard('{Enter}{End}')
    expect(button('7月')).toHaveFocus()
    button('外部').focus()
    rerender(view('2026-06-01', '2026-06-30'))
    expect(button('外部')).toHaveFocus()
    expect(change).not.toHaveBeenCalled()
  })

  it('returns to the last available month when the focused leap month disappears', async () => {
    const fixture = (locale: string) => <Month label="月历" locale={locale} value="2024-02-29" />
    const { container, rerender } = render(fixture('he-IL-u-ca-hebrew'))
    container.querySelector<HTMLButtonElement>('.eu-month-title')!.focus()
    await userEvent.keyboard('{Enter}{End}')
    const months = container.querySelectorAll('.eu-month-options button')
    expect(months).toHaveLength(13)
    expect(months[12]).toHaveFocus()

    rerender(fixture('zh-CN'))
    expect(screen.getByRole('button', { name: '12月' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: '2024年2月' })).toHaveFocus()
  })

  it('keeps the month grid navigable when new bounds exclude the displayed year', () => {
    const fixture = (min?: string, max?: string) => <Month label="月历" defaultValue="2026-01-12"
      minValue={min} maxValue={max} />
    const { rerender, container } = render(fixture())
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    fireEvent.click(screen.getByRole('button', { name: '下一年' }))
    rerender(fixture('2025-06-01', '2025-08-18'))
    expect(container.querySelector('.eu-month-title')).toHaveTextContent('2025年')
    expect(container.querySelectorAll('.eu-month-options button:enabled')).toHaveLength(3)
    rerender(fixture('2028-11-14', '2029-04-03'))
    expect(container.querySelector('.eu-month-title')).toHaveTextContent('2028年')
    expect(screen.getByRole('button', { name: '11月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '10月' })).toBeDisabled()
  })

  it('does not cross into BC and return a different civil date from the first day', () => {
    const { container } = render(<Month label="日期" defaultValue="0001-01-01" />)
    const first = container.querySelector<HTMLElement>('.eu-day[data-selected]')!
    fireEvent.keyDown(first, { key: 'ArrowLeft' })
    expect(container.querySelector('.eu-day[data-selected]')).toBe(first)
    expect(container.querySelector('.eu-month-header button:first-child')).toBeDisabled()
  })

  it('keeps the supplied civil date when the local calendar would clamp its year', () => {
    const { container, rerender } = render(<form>
      <Picker label="日期" name="opening" locale="ja-JP-u-ca-japanese" value="1800-01-01" />
    </form>)
    const value = () => new FormData(container.querySelector('form')!).get('opening')
    expect(value()).toBe('1800-01-01')
    rerender(<form><Picker label="日期" name="opening" locale="th-TH" value="9999-12-31" /></form>)
    expect(value()).toBe('9999-12-31')
    rerender(<form><Picker key="new" label="日期" name="opening" locale="fa-IR" defaultValue="0001-01-01" /></form>)
    expect(value()).toBe('0001-01-01')
  })

  it('keeps month titles and cells on the same calendar, including after bound changes', () => {
    const month = (locale: string, maxValue?: string) =>
      <Month label="日期" locale={locale} value="2024-02-29" maxValue={maxValue} />
    const { container, rerender } = render(month('th-TH-u-ca-buddhist'))
    const title = () => container.querySelector('.eu-month-title')!.textContent
    expect(title()).toContain('2567')
    rerender(month('th-TH-u-ca-buddhist', '9999-12-31'))
    expect(title()).toContain('2024')
    rerender(month('zh-CN-u-ca-chinese'))
    expect(title()).toBe('2024年2月')
    expect(container.querySelector('.eu-day[data-selected]')).toHaveTextContent('29')
  })

  it('keeps every month reachable when the Japanese era changes in May', () => {
    const { container } = render(<Month label="日付" locale="ja-JP-u-ca-japanese" defaultValue="2019-05-19" />)
    const title = container.querySelector<HTMLButtonElement>('.eu-month-title')!
    fireEvent.click(title)
    const buttons = container.querySelectorAll<HTMLButtonElement>('.eu-month-options button')
    expect(Array.from(buttons, button => button.textContent)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1 + '月'))
    expect(Array.from(buttons).filter(button => button.getAttribute('aria-pressed') === 'true')).toEqual([buttons[4]])
    fireEvent.click(buttons[3])
    expect(title).toHaveTextContent('4月')
    expect(container.querySelector('.eu-day[data-selected]')).toBeNull()
    fireEvent.click(title)
    const next = container.querySelector('.eu-month-header button:last-child')!
    expect(next).toBeEnabled()
    fireEvent.click(next)
    expect(title).toHaveTextContent('令和2年')
  })

  it('prevents navigation beyond the latest four-digit civil year', () => {
    const { container } = render(<Month label="日期" locale="en-US" defaultValue="9999-12-31" />)
    const last = container.querySelector<HTMLElement>('.eu-day[data-selected]')!
    expect(last).toHaveTextContent('31')
    fireEvent.keyDown(last, { key: 'ArrowRight' })
    expect(container.querySelector('.eu-day[data-selected]')).toBe(last)
    expect(container.querySelector('.eu-month-header button:last-child')).toBeDisabled()
  })

  it('matches the grid and editing direction to the calendar locale inside an opposite-direction host', () => {
    const fixture = (locale: string, dir: string) => <div dir={dir}>
      <Month label="日历" locale={locale} value="2026-05-13" />
      <Picker label="日期" locale={locale} value="2026-05-13" />
    </div>
    const { container, rerender } = render(fixture('ar-EG', 'ltr'))
    for (const [locale, host, calendar] of [['ar-EG', 'ltr', 'rtl'], ['zh-CN', 'rtl', 'ltr']]) {
      rerender(fixture(locale, host))
      expect(container.querySelector('.eu-calendar')).toHaveAttribute('dir', calendar)
      expect(container.querySelector('.eu-date-control')).toHaveAttribute('dir', calendar)
      fireEvent.click(container.querySelector('.eu-month-title')!)
      const months = container.querySelectorAll('.eu-month-options button')
      fireEvent.keyDown(months[4], { key: 'ArrowRight' })
      expect(months[calendar === 'rtl' ? 3 : 5]).toHaveFocus()
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    }
  })

  it('keeps the open month grid in the active calendar when the locale changes', () => {
    const month = (locale: string) => <Month label="日期" locale={locale} value="2024-02-29" />
    const { container, rerender } = render(month('th-TH-u-ca-buddhist'))
    const title = container.querySelector<HTMLButtonElement>('.eu-month-title')!
    fireEvent.click(title)
    expect(title).toHaveTextContent('2567')
    rerender(month('zh-CN'))
    expect(title).toHaveTextContent('2024年')
    expect(container.querySelectorAll('.eu-month-options [aria-pressed=true]')).toHaveLength(1)
    fireEvent.click(container.querySelector('.eu-month-options button')!)
    expect(title).toHaveTextContent('2024年1月')
  })

  it('submits civil dates unchanged across locales and clears a controlled date', () => {
    const form = (date: string | null) => <form><Picker label="日期" locale="en-US" value={date} name="opening" isReadOnly /></form>
    const { container, rerender } = render(form('2024-02-29'))
    const value = () => new FormData(container.querySelector('form')!).get('opening')
    expect(value()).toBe('2024-02-29')
    rerender(form(null))
    expect(value()).toBe('')
  })
})

it('preserves one animated glyph per decimal place in localized date fields', () => {
  const previousCSS = Object.getOwnPropertyDescriptor(window, 'CSS')
  const previousAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
  Object.defineProperty(window, 'CSS', { configurable: true, value: { ...window.CSS, supports: () => true } })
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true, value: () => ({ cancel() {}, finished: new Promise(() => {}) }),
  })
  try {
    for (const [locale, digits] of [
      ['ar-EG-u-ca-gregory-nu-arab', '٢٠'], ['zh-CN-u-nu-hanidec', '二〇'], ['en-US-u-nu-mathbold', '𝟐𝟎'],
    ]) {
      const field = (day: string) => <DatePicker locale={locale} label="日期" value={'2026-11-' + day} />
      const { container, rerender, unmount } = render(field('19'))
      rerender(field('20'))
      const next = container.querySelector('[data-type=day] + .eu-date-ink > span:last-child')
      expect(next, locale).toBeInTheDocument()
      expect(Array.from(next!.children, glyph => glyph.getAttribute('data-digit')), locale).toEqual(Array.from(digits))
      unmount()
    }
  } finally {
    for (const [host, key, descriptor] of [
      [window, 'CSS', previousCSS], [HTMLElement.prototype, 'animate', previousAnimate],
    ] as const) {
      if (descriptor) Object.defineProperty(host, key, descriptor)
      else Reflect.deleteProperty(host, key)
    }
  }
})
