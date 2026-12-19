import { expect, it, vi } from 'vitest'
import { subscribePointerMoves } from '../src/glass/pointer-moves.js'

it('resolves the innermost glass theme once per move and releases the last listener', () => {
  const outer = document.createElement('div')
  const inner = document.createElement('div')
  const item = document.createElement('button')
  outer.dataset.dkTheme = inner.dataset.dkTheme = 'graphite-sky'
  outer.append(inner)
  inner.append(item)
  document.body.append(outer)
  const first = vi.fn(), second = vi.fn()
  const closest = vi.spyOn(item, 'closest')
  const dropA = subscribePointerMoves(outer, first)
  const dropB = subscribePointerMoves(inner, second)
  try {
    const move = () => item.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
    move()
    expect(first).toHaveBeenLastCalledWith(expect.anything(), false)
    expect(second).toHaveBeenLastCalledWith(expect.anything(), true)
    expect(closest.mock.calls.filter(([query]) => query === '[data-dk-theme]')).toHaveLength(1)
    dropA()
    dropA()
    move()
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(2)
    dropB()
    move()
    expect(second).toHaveBeenCalledTimes(2)
  } finally {
    dropA()
    dropB()
    outer.remove()
  }
})
