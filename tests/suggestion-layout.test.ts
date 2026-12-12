import { expect, it, vi } from 'vitest'
import { watchSuggestionLayout } from '../src/search/suggestion-layout.js'

it('only follows finite, advancing suggestion animations', () => {
  const field = document.createElement('div'), menu = document.createElement('div')
  const timing = { endTime: 180 }
  const motion = { playState: 'running', playbackRate: 1, effect: { getComputedTiming: () => timing } }
  Object.defineProperty(menu, 'getAnimations', { value: () => [motion] })
  const layout = watchSuggestionLayout(field, menu, null, null, vi.fn())
  try {
    expect(layout.needsNextFrame()).toBe(true)
    motion.playbackRate = 0
    expect(layout.needsNextFrame()).toBe(false)
    motion.playbackRate = -1
    expect(layout.needsNextFrame()).toBe(true)
    motion.playState = 'paused'
    expect(layout.needsNextFrame()).toBe(false)
    motion.playState = 'running'
    timing.endTime = Infinity
    expect(layout.needsNextFrame()).toBe(false)
  } finally { layout.disconnect() }
})

it('follows notices and both columns without observing the whole page when intersections are unavailable', async () => {
  const root = document.createElement('main')
  const field = document.createElement('div'), column = document.createElement('section')
  const prior = document.createElement('article'), note = document.createElement('aside')
  const results = document.createElement('output')
  root.append(prior, note, field, column)
  column.append(results)
  document.body.append(root)
  const observed = new Set<Element>()
  const { IntersectionObserver, ResizeObserver } = window
  vi.stubGlobal('IntersectionObserver', undefined)
  vi.stubGlobal('ResizeObserver', class {
    observe(node: Element) { observed.add(node) }
    unobserve(node: Element) { observed.delete(node) }
    disconnect() { observed.clear() }
  })
  const queue = vi.fn()
  const layout = watchSuggestionLayout(field, null, null, results, queue)
  try {
    expect(observed.has(prior)).toBe(false)
    expect(observed.has(note)).toBe(true)
    const notice = document.createElement('aside')
    note.before(notice)
    await Promise.resolve()
    expect(observed.has(notice)).toBe(true)
    notice.remove()
    await Promise.resolve()
    expect(observed.has(notice)).toBe(false)
    queue.mockClear()
    column.dispatchEvent(new Event('transitionend'))
    expect(queue).toHaveBeenCalledOnce()
    // The final step can be painted a frame after the completion event.
    expect(layout.needsNextFrame()).toBe(true)
    expect(layout.needsNextFrame()).toBe(false)
    note.dispatchEvent(new Event('animationend'))
    expect(queue).toHaveBeenCalledOnce()
    expect(layout.needsNextFrame()).toBe(false)
    layout.disconnect()
    expect(observed.size).toBe(0)
    column.dispatchEvent(new Event('transitionend'))
    expect(queue).toHaveBeenCalledOnce()
  } finally {
    layout.disconnect()
    vi.stubGlobal('ResizeObserver', ResizeObserver)
    vi.stubGlobal('IntersectionObserver', IntersectionObserver)
    root.remove()
  }
})
