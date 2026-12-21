import { expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { useWheelStep } from '../src/lib/wheel-step.js'

it('binds once per actual host and resolves the latest callback without retaining detached targets', () => {
  const change = vi.fn()
  function Wheel({ step, visible }: { step: number; visible: boolean }) {
    const ref = useWheelStep<HTMLDivElement>(() => () => change(step))
    return visible ? <div ref={ref} /> : null
  }
  const view = render(<Wheel step={0} visible={false} />)
  view.rerender(<Wheel step={1} visible />)
  const one = view.container.firstElementChild!
  const move = (node: Element) => fireEvent.wheel(node, { deltaY: 100, cancelable: true })
  const bind = vi.spyOn(one, 'addEventListener')
  move(one)
  view.rerender(<Wheel step={2} visible />)
  move(one)
  expect(bind.mock.calls.filter(([name]) => name === 'wheel')).toHaveLength(0)
  view.rerender(<Wheel step={3} visible={false} />)
  move(one)
  view.rerender(<Wheel step={4} visible />)
  move(view.container.firstElementChild!)
  expect(change.mock.calls).toEqual([[1], [2], [4]])
})
