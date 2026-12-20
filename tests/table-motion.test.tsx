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
