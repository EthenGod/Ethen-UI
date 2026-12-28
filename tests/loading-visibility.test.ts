import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useLoadingVisibility } from '../src/lib/loading-visibility.js'

function animation(target: Element, iterations = Infinity) {
  return {
    animationName: 'skeleton',
    effect: { target, getTiming: () => ({ iterations }) },
    playbackRate: 1, currentTime: 0, finished: new Promise(() => {}),
  }
}

it('tracks a streamed shimmer from its event and confines legacy discovery to one row', () => {
  const theme = document.createElement('div')
  theme.className = 'eu-theme'
  const addPart = () => {
    const part = document.createElement('div')
    part.className = 'skeleton--shimmer'
    theme.append(part)
    return part
  }
  const first = addPart()
  const loops = [animation(first)]
  const scan = vi.fn(() => loops)
  Object.defineProperty(theme, 'getAnimations', { value: scan })
  const watch = vi.spyOn(IntersectionObserver.prototype, 'observe')
  const { unmount } = renderHook(() => useLoadingVisibility(theme, false))
  const start = (el: Element, loop?: ReturnType<typeof animation>) => {
    el.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }),
      { animationName: 'skeleton', animation: loop, pseudoElement: '::after' }))
  }
  const observed = () => watch.mock.calls.map(([element]) => element)
  expect(observed()).toContain(first)
  const next = addPart()
  start(next, animation(next))
  expect(observed()).toContain(next)
  const once = addPart()
  start(once, animation(once, 1))
  expect(observed()).not.toContain(once)
  expect(scan).toHaveBeenCalledTimes(1)
  const third = addPart(), fourth = addPart()
  const row = theme.appendChild(document.createElement('div'))
  row.setAttribute('data-eu-skeleton-sweep', '')
  row.append(third, fourth)
  const scanRow = vi.fn(() => [animation(third), animation(fourth)])
  Object.defineProperty(row, 'getAnimations', { value: scanRow })
  start(third)
  start(fourth)
  expect(scan).toHaveBeenCalledOnce()
  expect(scanRow).toHaveBeenCalledOnce()
  expect(observed()).toEqual([first, next, row])
  unmount()
  watch.mockRestore()
})
