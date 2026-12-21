import { expect, it, vi } from 'vitest'
import { pressRegion } from '../src/lib/pointer-boundary.js'
import { menuDrags, subscribeDragMoves, subscribePointerMoves } from '../src/glass/pointer-moves.js'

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

it('routes a held menu through capture once, including stopped moves and portal exits', () => {
  const outer = document.createElement('div')
  const portal = document.createElement('div')
  outer.dataset.dkTheme = portal.dataset.dkTheme = 'graphite-sky'
  const button = document.createElement('button')
  const popup = document.createElement('div')
  const command = document.createElement('div')
  const icon = document.createElement('span')
  button.setAttribute('aria-expanded', 'true')
  command.className = 'eu-command'
  outer.append(button)
  portal.append(popup)
  popup.append(command)
  command.append(icon)
  document.body.append(outer, portal)
  const first = vi.fn(), second = vi.fn()
  const a = new AbortController(), b = new AbortController()
  const added = vi.spyOn(window, 'addEventListener')
  const removed = vi.spyOn(window, 'removeEventListener')
  const closest = vi.spyOn(icon, 'closest')
  const move = (x: number, id = 2) => icon.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true, pointerType: 'mouse', buttons: 1, isPrimary: true, pointerId: id, clientX: x, clientY: 4,
  }))
  try {
    subscribeDragMoves(outer, a.signal, first)
    subscribeDragMoves(portal, b.signal, second)
    expect(added.mock.calls.filter(([name]) => name === 'pointermove')).toHaveLength(1)
    icon.addEventListener('pointermove', event => event.stopPropagation())
    button.getBoundingClientRect = () => new DOMRect(0, 0, 20, 20)
    const region = pressRegion(button, { clientX: 5, clientY: 4 })
    menuDrags.set(document, { id: 2, button, popup, region })
    move(5)
    expect(first).toHaveBeenLastCalledWith(expect.any(Event), false, button, popup)
    expect(second).toHaveBeenLastCalledWith(expect.any(Event), false, null, popup)
    move(25)
    expect(closest.mock.calls.filter(([query]) => query === '.eu-command')).toHaveLength(1)
    expect(first).toHaveBeenLastCalledWith(expect.any(Event), false, null, popup)
    expect(second).toHaveBeenLastCalledWith(expect.any(Event), false, command, popup)
    command.setAttribute('data-disabled', '')
    move(28)
    expect(second).toHaveBeenLastCalledWith(expect.any(Event), false, null, popup)
    a.abort()
    move(28, 3)
    expect(second).toHaveBeenLastCalledWith(expect.any(Event), false, undefined, popup)
    expect(first).toHaveBeenCalledTimes(3)
    expect(removed).not.toHaveBeenCalledWith('pointermove', expect.any(Function), true)
    move(-1)
    expect(menuDrags.has(document)).toBe(false)
    expect(second).toHaveBeenLastCalledWith(expect.any(Event), true, undefined, popup)
    menuDrags.set(document, { id: 3, button, popup, region })
    button.remove()
    popup.remove()
    b.abort()
    expect(menuDrags.has(document)).toBe(false)
    expect(removed).toHaveBeenCalledWith('pointermove', expect.any(Function), true)
    portal.append(icon)
    move(5)
    expect(second).toHaveBeenCalledTimes(5)
  } finally {
    a.abort()
    b.abort()
    added.mockRestore()
    removed.mockRestore()
    menuDrags.delete(document)
    outer.remove()
    portal.remove()
  }
})

it('rechecks the latest pointer against a scrolled opener without rereading each move', () => {
  const button = document.createElement('button')
  const bounds = vi.spyOn(button, 'getBoundingClientRect')
    .mockReturnValueOnce(new DOMRect(0, 0, 44, 44))
    .mockReturnValue(new DOMRect(0, 20, 44, 44))
  const region = pressRegion(button, { clientX: 22, clientY: 22 })
  expect(region.contains()).toBe(true)
  expect(region.contains({ clientX: 22, clientY: 12 })).toBe(true)
  expect(bounds).toHaveBeenCalledTimes(1)
  region.invalidate()
  expect(region.contains()).toBe(false)
  expect(region.contains({ clientX: 22, clientY: 44 })).toBe(true)
  expect(region.contains({ clientX: 22, clientY: 64 })).toBe(false)
  expect(bounds).toHaveBeenCalledTimes(2)
  bounds.mockRestore()
})

it.each(['pointerup', 'pointercancel', 'blur', 'pointerout', 'pointermove', 'detach'])(
  'shares an opener position watch and retires it on %s', reason => {
    const Observer = window.IntersectionObserver
    const entries: Array<(left: number) => void> = []
    const disconnected = vi.fn()
    vi.stubGlobal('IntersectionObserver', class extends Observer {
      constructor(notify: IntersectionObserverCallback, options: IntersectionObserverInit) {
        super(notify, options)
        entries.push(left => notify([
          { boundingClientRect: new DOMRect(left, 0, 44, 44) } as IntersectionObserverEntry,
        ], this))
      }
      disconnect = disconnected
    })
    const button = document.createElement('button')
    document.body.append(button)
    const bounds = vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 44, 44))
    const start = { clientX: 22, clientY: 22, pointerId: 1 }
    const release = vi.fn()
    const send = (type: string, pointerId = 1) => document.documentElement.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), { pointerId, buttons: 0, relatedTarget: null }))
    try {
      button.dataset.held = ''
      const press = pressRegion(button, start)
      expect(pressRegion(button, start, release)).toBe(press)
      expect(entries).toHaveLength(1)
      button.dispatchEvent(new Event('blur'))
      send('pointerup', 2)
      entries[0](.25)
      expect(disconnected).not.toHaveBeenCalled()
      entries[0](80)
      expect(release).toHaveBeenCalledTimes(1)
      expect(button.hasAttribute('data-held')).toBe(false)
      expect(press.contains()).toBe(false)
      expect(press.contains({ clientX: 102, clientY: 22 })).toBe(true)
      entries[0](0)
      expect(entries).toHaveLength(2)
      expect(press.contains()).toBe(true)
      expect(bounds).toHaveBeenCalledTimes(1)
      if (reason === 'detach') {
        button.remove()
        entries[1](0)
      } else if (reason === 'blur') window.dispatchEvent(new Event('blur'))
      else send(reason)
      expect(disconnected).toHaveBeenCalledTimes(2)
      entries[1](160)
      expect(entries).toHaveLength(2)
    } finally {
      send('pointercancel')
      button.remove()
      vi.stubGlobal('IntersectionObserver', Observer)
    }
  },
)
