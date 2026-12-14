import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { observeScrollTravel } from '../src/lib/scroll-activity.js'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function axes() {
  const frame = document.createElement('div'), view = document.createElement('div')
  const x = document.createElement('div'), y = document.createElement('div')
  frame.append(view, x, y)
  const range = vi.fn(() => 1000)
  Object.defineProperties(view, { scrollWidth: { get: range }, scrollHeight: { get: range } })
  const stopX = observeScrollTravel(view, x, false)
  const stopY = observeScrollTravel(view, y, true)
  function scroll(left: number, top: number) {
    view.scrollLeft = left
    view.scrollTop = top
    view.dispatchEvent(new Event('scroll'))
  }
  function visible(horizontal: boolean, vertical: boolean) {
    expect(x.hasAttribute('data-scroll-travel')).toBe(horizontal)
    expect(y.hasAttribute('data-scroll-travel')).toBe(vertical)
    expect(frame.hasAttribute('data-eu-travel-x')).toBe(horizontal)
    expect(frame.hasAttribute('data-eu-travel-y')).toBe(vertical)
  }
  function entering() {
    const effect = { transitionProperty: '--eu-scroll-reveal-y', playState: 'running', playbackRate: 1 }
    Object.defineProperty(frame, 'getAnimations', { value: () => [effect] })
    return effect
  }
  return { range, scroll, visible, entering, stopX, stopY }
}

it('keeps the 128px threshold and 500ms idle period per axis without animation APIs', () => {
  const { range, scroll, visible, stopX, stopY } = axes()
  scroll(-127, 100)
  visible(false, false)
  expect(range).not.toHaveBeenCalled()
  scroll(-128, 100)
  visible(true, false)
  vi.advanceTimersByTime(250)
  scroll(-128, 128)
  scroll(-128, 144)
  expect(range).toHaveBeenCalledTimes(2)
  visible(true, true)
  vi.advanceTimersByTime(250)
  visible(false, true)
  vi.advanceTimersByTime(250)
  visible(false, false)
  stopX()
  stopY()
})

it('counts distance from the last settled position after a pause', () => {
  const { scroll, visible, stopX, stopY } = axes()
  scroll(100, 100)
  vi.advanceTimersByTime(499)
  scroll(128, 100)
  visible(true, false)
  vi.advanceTimersByTime(2)
  scroll(128, 128)
  visible(true, false)
  scroll(128, 228)
  visible(true, true)
  stopX()
  stopY()
})

it('allows a late reveal its last paint without keeping the other axis open', () => {
  const { entering, scroll, visible, stopX, stopY } = axes()
  const effect = entering()
  scroll(150, 180)
  vi.advanceTimersByTime(640)
  visible(false, true)
  effect.playState = 'finished'
  vi.advanceTimersToNextFrame()
  visible(false, true)
  vi.advanceTimersToNextFrame()
  visible(false, false)
  stopX()
  stopY()
})

it('cancels a pending exit on new input and releases all work on unmount', () => {
  const { entering, scroll, visible, stopX, stopY } = axes()
  const effect = entering()
  scroll(0, 128)
  vi.advanceTimersByTime(550)
  effect.playState = 'finished'
  vi.advanceTimersToNextFrame()
  scroll(0, 148)
  vi.advanceTimersByTime(499)
  visible(false, true)
  vi.advanceTimersByTime(1)
  visible(false, false)

  effect.playState = 'running'
  scroll(0, 276)
  vi.advanceTimersByTime(600)
  visible(false, true)
  stopY()
  stopX()
  scroll(200, 512)
  visible(false, false)
  expect(vi.getTimerCount()).toBe(0)
})
