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

it('measures the overscan window without reading both distant tails', () => {
  const data = Array.from({ length: 256 }, (_, index) => String(index))
  const key = (id: string) => id
  const { container } = render(<DataTable label="文件" rows={data} getRowKey={key} getRowLabel={key}
    columns={[{ id: 'name', label: '名称', render: key }]} />)
  const body = container.querySelector('tbody')!
  const height = window.innerHeight
  const box = (index: number) => new DOMRect(-100, (index - 128) * height / 4, 1000, height / 4)
  vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(box(0))
  const reads = Array.from(body.rows, (row, i) => vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(box(i)))
  fireEvent.click(container.querySelector('thead input')!)
  expect(reads.reduce((count, read) => count + read.mock.calls.length, 0)).toBeLessThan(40)
  for (const [i, row] of Array.from(body.rows).entries()) {
    const { top, bottom } = box(i)
    expect(row.hasAttribute('data-bulk-offscreen')).toBe(bottom < -2 * height || top > 3 * height)
    expect(row.querySelector('input')).toBeChecked()
  }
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

it('retires externally cancelled sort paths before the next bulk sweep', () => {
  const rows = Array.from({ length: 100 }, (_, i) => String(i))
  const key = (name: string) => name
  const { container, getByRole } = render(<DataTable label="文件" rows={rows} getRowKey={key} getRowLabel={key}
    columns={[{ id: 'name', label: '名称', render: key, compare: (a, b) => Number(b) - Number(a) }]} />)
  const body = container.querySelector('tbody')!
  const moves: Array<{ cancel(): void; oncancel?: () => void }> = []
  body.animate = vi.fn()
  for (const row of body.rows) {
    vi.spyOn(row, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, row.sectionRowIndex * 45, 200, 45))
    Object.defineProperty(row, 'animate', { value: () => {
      const move = { cancel: vi.fn() }
      moves.push(move)
      return move
    } })
  }
  fireEvent.click(getByRole('button', { name: '名称' }))
  expect(moves.length).toBeGreaterThan(0)
  for (const move of moves) move.oncancel?.()
  fireEvent.click(container.querySelector('thead input')!)
  expect(body.rows[99]).toHaveAttribute('data-bulk-offscreen')
})

function sortPaths(rows: string[], order: string[], tops: number[]) {
  const compare = (a: string, b: string) => order.indexOf(a) - order.indexOf(b)
  const key = (value: string) => value
  const { container, getByRole } = render(<DataTable label="文件" rows={rows} getRowKey={key}
    columns={[{ id: 'name', label: '名称', render: key, compare }]} />)
  const body = container.querySelector('tbody')!
  const paths: Keyframe[][] = []
  body.animate = vi.fn()
  vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -800, 200, 2845))
  for (const row of Array.from(body.rows)) {
    vi.spyOn(row, 'getBoundingClientRect').mockImplementation(() =>
      new DOMRect(0, tops[row.sectionRowIndex], 200, 45))
    Object.defineProperty(row, 'animate', { value: (frames: Keyframe[]) => {
      paths.push(frames)
      return { cancel: vi.fn() }
    } })
  }
  fireEvent.click(getByRole('button', { name: '名称' }))
  return paths
}

it.each([false, true])('keeps ink on distant arrivals with a fixed overscan row: %s', fixed => {
  const rows = ['a', 'b', 'c', 'd']
  const order = ['b', 'd', 'a', 'c']
  const tops = [-800, 20, 65, 2000]
  if (fixed) {
    // A nearby offscreen row must not blank every visible row.
    rows.splice(1, 0, 'fixed')
    order.splice(1, 0, 'fixed')
    tops.splice(1, 0, -120)
  }
  const paths = sortPaths(rows, order, tops)
  expect(paths).toHaveLength(2)
  expect(new Set(paths.map(path => path[0].transform))).toEqual(new Set(['translateY(-10px)', 'translateY(10px)']))
  expect(Math.max(...paths.map(path => Number(path[0].opacity)))).toBe(.5)
  expect(paths.every(path => path.at(-1)?.opacity === 1)).toBe(true)
})

it('keeps a nearby row in front when a distant row arrives over its former position', () => {
  const paths = sortPaths(['a', 'b', 'c', 'd'], ['c', 'a', 'b', 'd'], [-800, 20, 65, 2000])
  const first = new Map(paths.map(path => [path[0].transform, path[0].opacity]))
  expect(first.get('translateY(-45px)')).toBe(1)
  expect(first.get('translateY(-10px)')).toBe(0)
})

it('continues from the painted row when a refresh changes its destination during a sort', () => {
  const key = (row: { id: string, value: number }) => row.id
  const table = (direction: 'ascending' | 'descending', first: number) =>
    <DataTable label="文件" rows={[{ id: 'a', value: first }, { id: 'b', value: 2 }]} getRowKey={key}
      columns={[{ id: 'value', label: '大小', render: key, compare: (a, b) => a.value - b.value }]}
      sort={{ column: 'value', direction }} />
  const { container, rerender } = render(table('ascending', 1))
  const body = container.querySelector('tbody')!
  const row = body.rows[0]
  const paths: Keyframe[][] = []
  let offset = 0
  body.animate = vi.fn()
  for (const el of Array.from(body.rows)) {
    vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() =>
      new DOMRect(0, 45 * el.sectionRowIndex + (el === row ? offset : 0), 200, 45))
    el.animate = vi.fn((frames) => {
      if (el === row) paths.push(frames as Keyframe[])
      return { cancel() { offset = 0 } } as Animation
    })
  }
  rerender(table('descending', 1))
  expect(paths[0][0].transform).toBe('translateY(-45px)')
  offset = -30
  row.style.opacity = '.7'
  rerender(table('descending', 1))
  expect(paths).toHaveLength(1)
  rerender(table('descending', 3))
  expect(body.rows[0]).toBe(row)
  expect(paths).toHaveLength(2)
  expect(paths[1][0]).toEqual({ transform: 'translateY(15px)', opacity: .7, pointerEvents: 'inherit', clipPath: 'none' })
  expect(paths[1].some(frame => frame.pointerEvents === 'none')).toBe(true)
  const hidden = paths[1].filter(frame => frame.opacity === 0)
  expect(hidden.length).toBeGreaterThan(0)
  for (const frame of hidden) expect(frame.clipPath).toBe('inset(50%)')
  expect(paths[1].at(-1)).toEqual({ transform: 'translateY(0px)', opacity: 1, pointerEvents: 'inherit', clipPath: 'none' })
  const bounds = vi.spyOn(body, 'getBoundingClientRect')
  offset = 8
  rerender(<DataTable label="文件" rows={[{ id: 'next', value: 1 }]} getRowKey={key}
    columns={[{ id: 'value', label: '大小', render: key, compare: (a, b) => a.value - b.value }]}
    sort={{ column: 'value', direction: 'descending' }} />)
  expect(offset).toBe(0)
  expect(bounds).not.toHaveBeenCalled()
  expect(body.rows[0]).toHaveTextContent('next')
})
