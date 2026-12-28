import { expect, it, vi } from 'vitest'
import { mountSwitchWash } from '../src/glass/switch-wash.js'
import { mountGlass } from '../src/glass/glass-runtime.js'

// Isolate each document's cached preferences, observers and normal maps.
// Only the layout and canvas APIs are mocked. The runtime writes real SVG.
function setup(content: string) {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const win = frame.contentWindow as Window & typeof globalThis
  const root = win.document.createElement('div')
  root.dataset.dkTheme = 'graphite-sky'
  root.innerHTML = content
  win.document.body.append(root)
  const targets = new Set<Element>()
  let notify: (entries: { target: Element }[]) => void
  class Resize {
    constructor(handler: typeof notify) { notify = handler }
    observe(node: Element) { targets.add(node) }
    unobserve(node: Element) { targets.delete(node) }
    disconnect() { targets.clear() }
  }
  Object.defineProperties(win, {
    ResizeObserver: { value: Resize },
    devicePixelRatio: { value: .05 },
    CanvasRenderingContext2D: { value: class {} },
    CSS: { value: { supports: (name: string) => name === 'backdrop-filter' } },
    matchMedia: { value: (query: string) => Object.assign(new win.EventTarget(), {
      matches: query === '(prefers-reduced-transparency:no-preference)' || query.includes('any-pointer:fine'),
    }) },
  })
  const context = {
    createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: vi.fn(), drawImage: vi.fn(),
  }
  vi.spyOn(win.HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  const encode = vi.spyOn(win.HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:,')
  const dispose = mountGlass(root)
  function resize(target: HTMLElement, width: number, height: number) {
    Object.defineProperties(target, {
      offsetWidth: { configurable: true, value: width },
      offsetHeight: { configurable: true, value: height },
    })
    notify([{ target }])
  }
  return { root, targets, resize, encode, context, close() { dispose?.(); frame.remove() } }
}

it('updates only the changed axis of a sliced lens and recomputes both axes when the cap changes', () => {
  const { root, resize, encode, close } = setup('<div class="dk-glass-surface" style="border-top-left-radius:10px"></div>')
  const surface = root.firstElementChild as HTMLElement
  try {
    resize(surface, 100, 50)
    const filter = root.querySelector('filter')!
    expect(filter.parentElement?.localName).toBe('defs')
    const tiles = Array.from(filter.querySelectorAll('feImage'))
    expect(tiles).toHaveLength(9)
    const bounds = (tile: Element) => ['x', 'y', 'width', 'height'].map(name => Number(tile.getAttribute(name)))
    expect(bounds(tiles[4])).toEqual([16, 16, 68, 18])
    const changes = new MutationObserver(() => {})
    changes.observe(filter, { attributes: true, subtree: true })
    const read = vi.spyOn(tiles[4], 'getAttribute')
    resize(surface, 160, 50)
    expect(read).not.toHaveBeenCalled()
    expect(changes.takeRecords().map(change => change.attributeName).sort())
      .toEqual(['width', 'width', 'width', 'width', 'x', 'x', 'x'])
    expect(bounds(tiles[4])).toEqual([16, 16, 128, 18])
    expect(bounds(tiles[8])).toEqual([144, 34, 32, 32])
    resize(surface, 160, 50)
    expect(changes.takeRecords()).toHaveLength(0)
    expect(encode).toHaveBeenCalledTimes(9)
    resize(surface, 160, 18)
    expect(bounds(tiles[4])).toEqual([8, 8, 144, 2])
    expect(bounds(tiles[8])).toEqual([152, 10, 24, 24])
    expect(encode).toHaveBeenCalledTimes(18)
    resize(surface, 100, 50)
    expect(bounds(tiles[4])).toEqual([16, 16, 68, 18])
    expect(encode).toHaveBeenCalledTimes(18)
    changes.disconnect()
  } finally { close() }
})

it('keeps text, digit and filter edits local while retiring moved, removed and pending lenses', async () => {
  const { root, targets, resize, close } = setup(`
    <div class="dk-glass-surface"></div>
    <span>Caption</span><svg><text><tspan>8</tspan></text></svg>
    <button class="dk-button">Save</button>
    <section><div class="dk-glass-surface"></div></section>
    <aside data-dk-theme="nested"></aside>`)
  const [surface, inner] = root.querySelectorAll<HTMLElement>('.dk-glass-surface')
  const button = root.querySelector('button')!
  try {
    resize(surface, 110, 80)
    resize(inner, 90, 90)
    resize(button, 45, 28)
    await Promise.resolve()
    expect(targets.size).toBe(3)
    const probe = vi.spyOn(surface, 'closest')
    root.querySelector('span')!.textContent = 'New caption'
    root.querySelector('tspan')!.replaceWith(root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'tspan'))
    await Promise.resolve()
    expect(probe).not.toHaveBeenCalled()
    button.remove()
    await Promise.resolve()
    expect(targets.has(button)).toBe(false)
    expect(probe).not.toHaveBeenCalled()
    root.querySelector('aside')!.append(root.querySelector('section')!)
    await Promise.resolve()
    expect(targets.has(inner)).toBe(false)
    expect(inner.style.getPropertyValue('--dk-glass-optics')).toBe('')
    expect(root.querySelectorAll('filter')).toHaveLength(1)
    surface.remove()
    await Promise.resolve()
    expect(targets.size).toBe(0)
    expect(root.querySelectorAll('filter')).toHaveLength(0)
  } finally { close() }
})

it('reuses live light canvases after a borrower closes, but drops them with their owner', () => {
  const { root, context, close } = setup('<button class="dk-button">First</button>')
  const doc = root.ownerDocument, win = doc.defaultView!
  const cleanups: Array<() => void> = []
  const mount = (mode: string) => {
    const sibling = root.cloneNode(false) as HTMLElement
    sibling.dataset.dkMode = mode
    sibling.append(root.firstElementChild!.cloneNode(true))
    doc.body.append(sibling)
    const dispose = mountGlass(sibling)!
    cleanups.push(dispose)
    return sibling
  }
  const press = (theme: HTMLElement) => {
    const button = theme.firstElementChild!
    const event = new win.Event('pointerdown', { bubbles: true })
    button.dispatchEvent(Object.assign(event, {
      isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 4, clientY: 5,
    }))
  }
  try {
    root.dataset.dkMode = 'dark'
    press(root)
    expect(context.putImageData).toHaveBeenCalledTimes(2)
    press(mount('dark'))
    expect(context.putImageData).toHaveBeenCalledTimes(2)
    cleanups.pop()!()
    press(mount('light'))
    expect(context.putImageData).toHaveBeenCalledTimes(4)
    const dark = mount('dark')
    press(dark)
    expect(context.putImageData).toHaveBeenCalledTimes(4)
    // No duplicate pixel buffers: the live page is the actual copy source.
    expect(context.drawImage.mock.calls.at(-1)?.[0] === dark.querySelector('.dk-light-sheen')).toBe(true)
    expect(context.drawImage.mock.calls.at(-2)?.[0] === root.querySelector('.dk-light-sheen')).toBe(true)
    cleanups.pop()!()
    root.remove()
    press(mount('dark'))
    expect(context.putImageData).toHaveBeenCalledTimes(6)
  } finally {
    cleanups.forEach(dispose => dispose())
    close()
  }
})

it('tracks a fading touch highlight but skips hidden toast geometry until a reversal', async () => {
  const { root, close } = setup(
    '<div class="eu-toast"><div class="eu-toast-surface"></div><div class="eu-toast-content"></div></div>',
  )
  const doc = root.ownerDocument, win = doc.defaultView!
  const row = root.querySelector<HTMLElement>('.eu-toast')!
  const light = root.querySelector<HTMLElement>('.dk-light-clip')!
  const read = vi.spyOn(row.firstElementChild!, 'getBoundingClientRect')
  const hit = vi.fn(() => row.lastElementChild)
  Object.defineProperty(doc, 'elementFromPoint', { value: hit })
  const pointer = async (type: string, x: number) => {
    row.lastElementChild!.dispatchEvent(Object.assign(new win.Event(type, { bubbles: true }), {
      isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch', clientX: x, clientY: 5,
    }))
    await new Promise(resolve => win.requestAnimationFrame(resolve))
  }
  try {
    await pointer('pointerdown', 80)
    expect(light.hasAttribute('data-on')).toBe(true)
    row.dataset.euSwipe = ''
    light.style.opacity = '.2'
    await pointer('pointermove', 70)
    expect(light.hasAttribute('data-covered')).toBe(true)
    hit.mockClear()
    read.mockClear()
    await pointer('pointermove', 60)
    expect(hit).toHaveBeenCalled()
    expect(read).toHaveBeenCalled()
    light.style.opacity = '0'
    hit.mockClear()
    read.mockClear()
    await pointer('pointermove', 50)
    expect(hit).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
    delete row.dataset.euSwipe
    await pointer('pointermove', 80)
    expect(read).toHaveBeenCalled()
    expect(light.hasAttribute('data-covered')).toBe(false)
    await pointer('pointerup', 80)
    expect(light.hasAttribute('data-on')).toBe(false)
  } finally { close() }
})

it('starts switch mask observers on the first lens and disconnects when the last leaves', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const win = frame.contentWindow as Window & typeof globalThis
  const root = win.document.body
  const start = vi.fn(), stop = vi.fn(), observe = vi.fn()
  class Watch {
    constructor() { start() }
    observe = observe
    unobserve() {}
    disconnect = stop
  }
  Object.defineProperties(win, {
    CSS: { value: { supports: () => true } },
    ResizeObserver: { value: Watch },
    IntersectionObserver: { value: Watch },
  })
  const changes = new win.MutationObserver(() => {})
  changes.observe(root, { childList: true })
  const mask = mountSwitchWash(root, win.document.createElement('div'), 640, () => true, vi.fn())!
  const track = win.document.createElement('span')
  track.className = 'dk-switch'
  track.innerHTML = '<span class="dk-thumb"></span>'
  try {
    expect(start).not.toHaveBeenCalled()
    for (let i = 1; i <= 2; i++) {
      root.append(track)
      mask.update(changes.takeRecords())
      expect(start).toHaveBeenCalledTimes(2)
      expect(observe).toHaveBeenCalledTimes(i * 2)
      track.remove()
      mask.update(changes.takeRecords())
      expect(stop).toHaveBeenCalledTimes(i * 2)
    }
  } finally {
    mask.dispose()
    changes.disconnect()
    frame.remove()
  }
})
