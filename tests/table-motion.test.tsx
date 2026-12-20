import { expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { DataTable } from '../src/index.js'

it('keeps row washes near the viewport and clears bulk hints on interruption and unmount', () => {
  const rows = Array.from({ length: 100 }, (_, i) => String(i))
  const key = (name: string) => name
  const { container, unmount } = render(<DataTable label="文件" rows={rows} getRowKey={key} getRowLabel={key}
    columns={[{ id: 'name', label: '名称', render: key }]} />)
  const body = container.querySelector('tbody')!
  const all = container.querySelector('thead input')!
  const far = body.rows[99]
  const near = body.rows[0]
  const visible = vi.spyOn(near, 'getBoundingClientRect').mockReturnValue(new DOMRect(-8000, 25, 9000, 45))
  const distant = vi.spyOn(far, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 10000, 200, 45))
  fireEvent.click(near.querySelector('input')!)
  expect(distant).not.toHaveBeenCalled()
  fireEvent.click(all)
  expect(visible).toHaveBeenCalledTimes(1)
  expect(near).not.toHaveAttribute('data-bulk-offscreen')
  expect(far).toHaveAttribute('data-bulk-offscreen')
  expect(far.querySelector('input')).toBeChecked()
  fireEvent.click(far.querySelector('input')!)
  expect(far).not.toHaveAttribute('data-bulk-offscreen')
  expect(far.querySelector('input')).not.toBeChecked()
  expect(distant).toHaveBeenCalledTimes(1)
  fireEvent.click(all)
  fireEvent.click(all)
  expect(far).toHaveAttribute('data-bulk-offscreen')
  unmount()
  expect(far).not.toHaveAttribute('data-bulk-offscreen')
})

it('recognizes unchanged bulk layouts on a controlled refresh and leaves every row animated after layout changes', () => {
  const rows = Array.from({ length: 80 }, (_, i) => String(i))
  const key = (name: string) => name
  const table = (keys: readonly string[], values = rows, heading = '名称', disabled = '1', render = key) =>
    <DataTable label="文件" rows={[...values]} getRowKey={key} getRowLabel={name => name}
      columns={[{ id: 'name', label: heading, render }]}
      selectedKeys={keys} isRowDisabled={name => name === disabled} />
  const { container, rerender } = render(table([]))
  const far = container.querySelector('tbody')!.rows[79]
  const distant = vi.spyOn(far, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 10000, 200, 45))
  rerender(table(rows))
  expect(far).toHaveAttribute('data-bulk-offscreen')
  expect(distant).toHaveBeenCalledOnce()
  rerender(table([], [...rows].reverse()))
  expect(far).not.toHaveAttribute('data-bulk-offscreen')
  rerender(table(rows))
  rerender(table([], rows, '不同长度的列标题'))
  rerender(table(rows, rows, '不同长度的列标题', '2'))
  rerender(table([], rows, '不同长度的列标题', '2', name => name === '10' ? '更新' : name))
  expect(distant).toHaveBeenCalledOnce()
  expect(far).not.toHaveAttribute('data-bulk-offscreen')
  expect(container.querySelector('tbody')!.rows[10]).toHaveTextContent('更新')
})
