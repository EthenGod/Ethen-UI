import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GlassSelection, GlassSurface, GlassTheme } from '../src/glass/index.js'
import { mountGlass } from '../src/glass/glass-runtime.js'

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) })
})

describe('glass material isolation', () => {
  it('defaults to dark when the system is light', () => {
    const { container } = render(<GlassTheme effects={false} />)
    expect(container.firstElementChild).toHaveAttribute('data-dk-mode', 'dark')
  })

  it('keeps sibling themes independent and provides a usable surface without canvas', () => {
    render(<><GlassTheme mode="light" effects={false}><GlassSurface data-testid="light">浅色</GlassSurface></GlassTheme><GlassTheme mode="dark" effects={false}><GlassSurface data-testid="dark">深色</GlassSurface></GlassTheme><button>普通按钮</button></>)
    expect(screen.getByTestId('light').closest('[data-dk-mode]')).toHaveAttribute('data-dk-mode', 'light')
    expect(screen.getByTestId('dark').closest('[data-dk-mode]')).toHaveAttribute('data-dk-mode', 'dark')
    expect(screen.getByRole('button', { name: '普通按钮' }).closest('[data-dk-theme]')).toBeNull()
    expect(document.querySelector('.dk-light-overlay')).toBeNull()
  })

  it('updates system appearance and releases its media subscription', () => {
    const listeners = new Set<() => void>()
    const query = { matches: false, addEventListener: vi.fn((_event, fn: () => void) => listeners.add(fn)), removeEventListener: vi.fn((_event, fn: () => void) => listeners.delete(fn)) }
    vi.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList)
    const view = render(<GlassTheme mode="system" effects={false}><GlassSurface>材质</GlassSurface></GlassTheme>)
    expect(view.container.firstChild).toHaveAttribute('data-dk-mode', 'light')
    act(() => { query.matches = true; listeners.forEach(notify => notify()) })
    expect(view.container.firstChild).toHaveAttribute('data-dk-mode', 'dark')
    view.unmount()
    expect(listeners.size).toBe(0)
  })

  it('follows selection changes and disconnects after unmount', async () => {
    const view = render(<GlassTheme effects={false}><div className="dk-tab-list"><GlassSelection /><button aria-selected="true">一</button><button aria-selected="false">二</button></div></GlassTheme>)
    const buttons = screen.getAllByRole('button')
    Object.defineProperty(buttons[0], 'offsetLeft', { configurable: true, value: 12 })
    Object.defineProperty(buttons[1], 'offsetLeft', { configurable: true, value: 80 })
    const pane = view.container.querySelector('.dk-selection-pane') as HTMLElement
    act(() => { buttons[0].setAttribute('aria-selected', 'false'); buttons[1].setAttribute('aria-selected', 'true') })
    await waitFor(() => expect(pane.style.transform).toMatch(/translate\(80px(?:, ?0px)?\)/))
    view.unmount()
    buttons[1].setAttribute('aria-selected', 'false')
    buttons[0].setAttribute('aria-selected', 'true')
    await Promise.resolve()
    expect(pane.style.transform).toMatch(/translate\(80px(?:, ?0px)?\)/)
  })

  it('follows fixed-size buttons when only their group alignment or spacing changes', async () => {
    render(<GlassTheme effects={false}><div role="tablist" aria-label="查看方式">
      <GlassSelection /><button role="tab" aria-selected="true">列表</button><button role="tab" aria-selected="false">网格</button>
    </div></GlassTheme>)
    const track = screen.getByRole('tablist')
    const selected = screen.getByRole('tab', { name: '列表' })
    const pane = track.querySelector('.dk-selection-pane') as HTMLElement
    Object.defineProperty(selected, 'offsetLeft', {
      configurable: true,
      get: () => track.classList.contains('aligned') ? 4 : 80 + parseInt(track.style.gap || '0', 10),
    })
    track.style.gap = '12px'
    await waitFor(() => expect(pane.style.transform).toContain('translate(92px'))
    track.classList.add('aligned')
    await waitFor(() => expect(pane.style.transform).toContain('translate(4px'))
  })

  it('removes the original runtime host and input handlers when disposed', () => {
    const oldCanvas = Object.getOwnPropertyDescriptor(window, 'CanvasRenderingContext2D')
    const oldCSS = Object.getOwnPropertyDescriptor(window, 'CSS')
    const oldAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
    const oldDpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')
    Object.defineProperty(window, 'CanvasRenderingContext2D', { configurable: true, value: class {} })
    Object.defineProperty(window, 'CSS', { configurable: true, value: { supports: () => false } })
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 0.01 })
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: () => ({ cancel() {}, onfinish: null }) })
    const context = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {} }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    const root = document.createElement('div')
    root.dataset.dkTheme = 'graphite-sky'
    const surface = document.createElement('div')
    surface.className = 'dk-glass-surface'
    root.append(surface)
    document.body.append(root)
    const press = () => {
      const event = new Event('pointerdown', { bubbles: true })
      Object.assign(event, { isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 1, clientY: 1 })
      surface.dispatchEvent(event)
    }
    let dispose: (() => void) | undefined
    try {
      dispose = mountGlass(root)
      expect(root.querySelector('.dk-light-overlay')).not.toBeNull()
      press()
      expect(surface).toHaveAttribute('data-dk-glass-contact')
      dispose?.()
      dispose = undefined
      expect(root.querySelector('.dk-light-overlay')).toBeNull()
      expect(surface).not.toHaveAttribute('data-dk-glass-contact')
      press()
      expect(surface).not.toHaveAttribute('data-dk-glass-contact')
    } finally {
      dispose?.()
      root.remove()
      for (const [target, key, descriptor] of [[window, 'CanvasRenderingContext2D', oldCanvas], [window, 'CSS', oldCSS], [window, 'devicePixelRatio', oldDpr], [HTMLElement.prototype, 'animate', oldAnimate]] as const) {
        if (descriptor) Object.defineProperty(target, key, descriptor)
        else Reflect.deleteProperty(target, key)
      }
    }
  })
})
