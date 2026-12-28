import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'
import userEvent from '@testing-library/user-event'
import { type ReactNode, useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Theme, ToastProvider, useToast, useToastHistory, type ToastApi } from '../src/index.js'
import { GlassTheme, GlassToastProvider, useGlassToast, useGlassToastHistory } from '../src/glass/index.js'

function Queue({ glass, children, limit, historyLimit, historyDuration, timeout = 0 }: {
  glass: boolean; children: ReactNode; limit?: number; historyLimit?: number; historyDuration?: number; timeout?: number
}) {
  const props = { limit, historyLimit, historyDuration, timeout, label: glass ? '玻璃通知' : '默认通知', children }
  return glass ? <GlassTheme effects={false}><GlassToastProvider {...props} /></GlassTheme>
    : <Theme><ToastProvider {...props} /></Theme>
}

for (const glass of [false, true]) describe(glass ? 'glass toasts' : 'default toasts', () => {
  const useMessages = glass ? useGlassToast : useToast
  function setup(limit?: number, timeout?: number) {
    let api!: ToastApi
    const renders = vi.fn()
    function Trigger() {
      api = useMessages()
      renders()
      return <button>归档</button>
    }
    const view = render(<Queue glass={glass} limit={limit} timeout={timeout}><Trigger /></Queue>)
    return { api, renders, view }
  }

  it('replaces the same id, updates in place and never refreshes a subscribed trigger', async () => {
    const { api, renders } = setup()
    const undo = vi.fn(), onClose = vi.fn()
    const count = renders.mock.calls.length
    act(() => { api.add({ id: 'archive', title: '正在归档', tone: 'loading' }) })
    const message = screen.getByRole('dialog', { name: '正在归档' })
    expect(message.closest(glass ? '.eu-glass-theme' : '.eu-theme')).toBeTruthy()
    expect(!!message.querySelector('.dk-glass-surface')).toBe(glass)
    act(() => api.update('archive', { title: '已归档', description: '2 张照片', tone: 'success' }))
    expect(screen.getByRole('dialog', { name: '已归档' })).toBe(message)
    expect(message).toHaveAccessibleDescription('2 张照片')
    act(() => { api.add({ id: 'archive', title: '已归档 3 张照片', action: { label: '撤销', onPress: undo }, onClose }) })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(message).not.toHaveAccessibleDescription()
    expect(message).toHaveAttribute('data-tone', 'info')
    expect(renders).toHaveBeenCalledTimes(count)
    await userEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(message).not.toBeInTheDocument())
    expect(onClose).toHaveBeenCalledOnce()
    expect(undo).toHaveBeenCalledOnce()
  })

  it('keeps omitted fields but removes an expired action and description on explicit clear', () => {
    const { api } = setup()
    const onClose = vi.fn()
    act(() => { api.add({ id: 'favorite', title: '已收藏', description: '山野',
      action: { label: '撤销', onPress: vi.fn() }, onClose }) })
    const row = screen.getByRole('dialog', { name: '已收藏' })
    act(() => api.update('favorite', { title: '已同步' }))
    expect(within(row).getByRole('button', { name: '撤销' })).toBeInTheDocument()
    expect(row).toHaveAccessibleDescription('山野')
    act(() => api.update('favorite', { action: undefined, description: undefined }))
    expect(screen.getByRole('dialog', { name: '已同步' })).toBe(row)
    expect(within(row).queryByRole('button', { name: '撤销' })).not.toBeInTheDocument()
    expect(row).not.toHaveAccessibleDescription()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('keeps two outlines, locks the drag axis and settles a horizontal drag', async () => {
    const { api } = setup()
    const onClose = vi.fn()
    act(() => {
      for (let i = 0; i < 5; i++) api.add({ title: '置顶' + i, onClose })
    })
    const stack = screen.getByRole('region')
    const front = screen.getByRole('dialog', { name: '置顶4' })
    expect(Array.from(stack.querySelectorAll('[data-folded]'), el => el.getAttribute('data-folded')))
      .toEqual(['middle', 'back', 'hidden', 'hidden'])
    Object.defineProperty(front, 'offsetWidth', { value: 368 })
    const point = (clientX: number, clientY = 30) =>
      ({ pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX, clientY })
    for (const [dx, dy, release] of [[-20, 0, -20], [-140, 0, -20], [0, 60, -120]]) {
      fireEvent.pointerDown(front, point(240))
      expect(front).toHaveAttribute('data-eu-pressed')
      fireEvent.pointerMove(front, point(240 + dx, 30 + dy))
      expect(front).toHaveAttribute('data-eu-pressed')
      expect(stack.hasAttribute('data-eu-moving')).toBe(!!dy)
      fireEvent.pointerUp(front, point(240 + release))
      fireEvent.click(front)
      expect(stack).not.toHaveAttribute('data-eu-open')
      expect(front).not.toHaveAttribute('data-eu-swipe')
      expect(front).not.toHaveAttribute('data-eu-returning')
      expect(front).not.toHaveAttribute('data-eu-pressed')
    }
    fireEvent.pointerDown(front, point(160))
    fireEvent.pointerMove(front, point(20))
    fireEvent.pointerCancel(front, point(20))
    expect(front).not.toHaveAttribute('data-eu-dragging')
    expect(front).not.toHaveAttribute('data-eu-pressed')
    fireEvent.pointerDown(front, point(160))
    fireEvent.pointerMove(front, point(120))
    fireEvent.blur(window)
    expect(front).not.toHaveAttribute('data-eu-pressed')
    expect(front).not.toHaveAttribute('data-eu-dragging')
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(front, point(160))
    fireEvent.pointerUp(front, point(71))
    await waitFor(() => expect(front).not.toBeInTheDocument())
    expect(onClose).toHaveBeenCalledOnce()
    expect(stack.querySelectorAll('[data-folded=hidden]')).toHaveLength(1)
  })

  it('does not transfer a departing swipe to a synchronously replaced notification', () => {
    const { api } = setup()
    const onClose = vi.fn(() => api.add({ id: 'sync', title: '重试' }))
    act(() => {
      api.add({ title: '前一条' })
      api.add({ id: 'sync', title: '同步', onClose })
    })
    const row = screen.getByRole('dialog', { name: '同步' })
    Object.defineProperty(row, 'offsetWidth', { value: 368 })
    const point = (clientX: number, clientY = 160) => ({ clientX, clientY, pointerId: 1, isPrimary: true, button: 0 })
    // A fast vertical release may arrive before any move. Its compatibility
    // click must not open the stack or dismiss a message.
    fireEvent.pointerDown(row, point(120))
    fireEvent.pointerUp(row, point(120, 90))
    fireEvent.click(row)
    expect(screen.getByRole('region')).not.toHaveAttribute('data-eu-open')
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(row, point(170))
    fireEvent.pointerMove(row, point(50))
    fireEvent.pointerUp(row, point(50))
    expect(onClose).toHaveBeenCalledOnce()
    const replacement = screen.getByRole('dialog', { name: '重试' })
    expect(replacement).not.toHaveAttribute('data-eu-swipe')
    expect(replacement).not.toHaveAttribute('data-eu-returning')
    expect(replacement.style.getPropertyValue('--eu-toast-exit-height')).toBe('')
    fireEvent.pointerDown(replacement, point(170))
    fireEvent.pointerMove(replacement, point(190))
    expect(replacement).toHaveAttribute('data-eu-swipe', 'right')
    fireEvent.pointerCancel(replacement, point(190))
  })

  it('keeps the new feather when an interrupted return finishes late', async () => {
    const { api } = setup()
    act(() => { api.add({ title: '折返' }) })
    const row = screen.getByRole('dialog', { name: '折返' })
    const done: Array<() => void> = []
    Object.defineProperty(row, 'getAnimations', { value: () => [{
      transitionProperty: '--eu-toast-offset',
      finished: new Promise<void>(resolve => done.push(resolve)),
    }] })
    const point = (clientX: number) => ({ clientX, pointerId: 1, isPrimary: true, button: 0 })
    for (const x of [85, 115]) {
      fireEvent.pointerDown(row, point(100))
      fireEvent.pointerMove(row, point(x))
      fireEvent.pointerUp(row, point(x))
    }
    await act(async () => { done[0]() })
    expect(row).toHaveAttribute('data-eu-returning', 'right')
    await act(async () => { done[1]() })
    expect(row).not.toHaveAttribute('data-eu-returning')
  })

  it('immediately pans both ends, resists extra travel and returns to the same boundary', () => {
    const { api } = setup()
    act(() => { api.add({ title: '一' }); api.add({ title: '二' }) })
    const region = screen.getByRole('region'), row = screen.getByText('二')
    fireEvent.click(row)
    const point = (clientY: number) => ({ pointerType: 'touch', clientY, pointerId: 1, isPrimary: true, button: 0 })
    const pull = () => parseFloat(region.style.getPropertyValue('--eu-toast-pull') || '0')
    Object.defineProperties(region, { scrollHeight: { value: 800 }, clientHeight: { value: 400 } })
    vi.useFakeTimers()
    try {
      for (const direction of [1, -1]) {
        const stop = direction > 0 ? -400 : 0
        region.scrollTop = stop + direction * 30
        fireEvent.pointerDown(row, point(0))
        fireEvent.pointerMove(row, point(direction * 12))
        expect(region.scrollTop).toBe(stop + direction * 18)
        expect(pull()).toBe(0)
        fireEvent.pointerMove(row, point(direction * 90))
        const initial = direction * pull()
        expect(initial).toBeGreaterThan(0)
        fireEvent.pointerMove(row, point(direction * 150))
        expect(direction * pull()).toBeGreaterThan(initial)
        expect(direction * pull()).toBeLessThan(2 * initial)
        fireEvent.pointerUp(row, point(direction * 150))
        act(() => vi.advanceTimersByTime(90))
        const caught = pull()
        expect(direction * caught).toBeGreaterThan(0)
        fireEvent.pointerDown(row, point(0))
        act(() => vi.advanceTimersByTime(200))
        expect(pull()).toBe(caught)
        fireEvent.pointerCancel(row, point(0))
        act(() => vi.advanceTimersByTime(700))
        expect(pull()).toBe(0)
        expect(Math.abs(region.scrollTop)).toBe(Math.abs(stop))
        expect(region).toHaveAttribute('data-eu-open')
      }
    } finally { vi.useRealTimers() }
  })

  it('allows keyboard folding only from the advertised front card', () => {
    const { api } = setup()
    act(() => { api.add({ title: '后排' }); api.add({ title: '前排' }) })
    const region = screen.getByRole('region')
    fireEvent.click(screen.getByText('前排'))
    const older = screen.getByRole('dialog', { name: '后排' })
    act(() => older.focus())
    for (const key of ['Enter', ' ']) {
      fireEvent.keyDown(older, { key })
      expect(region).toHaveAttribute('data-eu-open')
      expect(older).toHaveFocus()
    }
    fireEvent.keyDown(older, { key: 'Escape' })
    expect(region).not.toHaveAttribute('data-eu-open')
    expect(screen.getByRole('dialog', { name: '前排' })).toHaveFocus()
  })

  it('rebinds wheel and outside presses when the portal host changes', () => {
    const a = document.createElement('div'), b = document.createElement('div')
    document.body.append(a, b)
    let api!: ToastApi
    function Trigger() { api = useMessages(); return null }
    const Provider = glass ? GlassToastProvider : ToastProvider
    const queue = (target: HTMLDivElement) => <UNSAFE_PortalProvider getContainer={() => target}>
      <Provider timeout={0}><Trigger /></Provider>
    </UNSAFE_PortalProvider>
    const view = render(queue(a))
    try {
      act(() => { api.add({ title: '后排' }); api.add({ title: '前排' }) })
      fireEvent.click(within(a).getByText('前排'))
      view.rerender(queue(b))
      const region = within(b).getByRole('region')
      expect(a.querySelector('.eu-toast-region')).toBeNull()
      expect(fireEvent.wheel(region, { deltaY: 90 })).toBe(false)
      fireEvent.pointerDown(region)
      expect(region).toHaveAttribute('data-eu-open')
      fireEvent.pointerDown(a)
      expect(region).not.toHaveAttribute('data-eu-open')
    } finally { view.unmount(); a.remove(); b.remove() }
  })

  it('clears the final shadow offset on collapse before the next animation frame', () => {
    const { api } = setup()
    act(() => { api.add({ title: '后排' }); api.add({ title: '前排' }) })
    const region = screen.getByRole('region'), row = screen.getByText('前排')
    fireEvent.click(row)
    const shadow = region.querySelector<HTMLElement>('.eu-toast-shadow')!
    const point = (clientY: number) => ({ clientY, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0 })
    vi.useFakeTimers()
    try {
      fireEvent.pointerDown(row, point(200))
      fireEvent.pointerMove(row, point(150))
      act(() => vi.advanceTimersByTime(20))
      if (glass) expect(shadow.style.getPropertyValue('--eu-toast-pull')).not.toBe('')
      fireEvent.pointerMove(row, point(200))
      expect(region.style.getPropertyValue('--eu-toast-pull')).toBe('')
      fireEvent.pointerDown(document.body)
      expect(region).not.toHaveAttribute('data-eu-open')
      expect(shadow.style.getPropertyValue('--eu-toast-pull')).toBe('')
    } finally { vi.useRealTimers() }
  })

  it('tracks every pull, shares range reads within a frame and rechecks after resize', () => {
    const { api } = setup()
    act(() => { api.add({ title: '第一条' }); api.add({ title: '前排' }) })
    const region = screen.getByRole('region'), row = screen.getByText('前排')
    fireEvent.click(row)
    const height = vi.fn(() => 480)
    Object.defineProperties(region, { scrollHeight: { get: height }, clientHeight: { value: 400 } })
    const point = (clientY: number) => ({ clientY, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0 })
    vi.useFakeTimers()
    try {
      fireEvent.pointerDown(row, point(200))
      let previous = 0
      for (let y = 180; y > 100; y -= 5) {
        fireEvent.pointerMove(row, point(y))
        const pull = parseFloat(region.style.getPropertyValue('--eu-toast-pull'))
        expect(pull).toBeLessThan(previous)
        previous = pull
      }
      expect(height).toHaveBeenCalledOnce()
      act(() => vi.advanceTimersByTime(20))
      const shadowPulls = () => Array.from(region.querySelectorAll<HTMLElement>('.eu-toast-shadow'),
        shadow => shadow.style.getPropertyValue('--eu-toast-pull'))
      const expected = glass ? region.style.getPropertyValue('--eu-toast-pull') : ''
      expect(shadowPulls()).toEqual([expected, expected])
      act(() => { api.add({ title: '按住时新增' }) })
      expect(shadowPulls()).toEqual([expected, expected, expected])
      height.mockReturnValue(720)
      fireEvent.pointerMove(row, point(350))
      expect(region.scrollTop).toBe(-150)
      expect(region.style.getPropertyValue('--eu-toast-pull')).toBe('')
      fireEvent.pointerCancel(row, point(350))
      expect(shadowPulls()).toEqual(['', '', ''])
    } finally { vi.useRealTimers() }
  })

  it('keeps the edge mask and row observers through updates and only observes new rows', async () => {
    const { api } = setup()
    const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
    const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve')
    act(() => {
      for (let i = 0; i < 3; i++) api.add({ id: String(i), title: '第' + i + '条' })
    })
    const region = screen.getByRole('region')
    fireEvent.click(screen.getByText('第2条'))
    const rows = Array.from(region.querySelectorAll<HTMLElement>('.eu-toast'))
    Object.defineProperties(region, { scrollHeight: { value: 800 }, clientHeight: { value: 400 } })
    vi.spyOn(region.parentElement!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 64, 400, 400))
    rows.forEach((row, i) => vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 115 - i * 60, 368, 52)))
    fireEvent.scroll(region)
    const mask = () => rows[1].style.getPropertyValue('--eu-toast-veil')
    expect(mask()).toBe('linear-gradient(transparent 9px, black 33px)')
    observe.mockClear()
    act(() => api.update('1', { title: '已更新' }))
    expect(screen.getByRole('dialog', { name: '已更新' })).toBe(rows[1])
    expect(mask()).toBe('linear-gradient(transparent 9px, black 33px)')
    const watched = () => observe.mock.calls.filter(([el]) => el.matches('.eu-toast,.eu-toast-region'))
    expect(watched()).toHaveLength(0)
    act(() => { api.add({ id: 'new', title: '新增' }) })
    const added = screen.getByRole('dialog', { name: '新增' })
    expect(watched()).toEqual([[added]])
    act(() => api.close('new'))
    await waitFor(() => expect(unobserve).toHaveBeenCalledWith(added))
    region.scrollTop = -400
    fireEvent.scroll(region)
    expect(mask()).toBe('')
  })

  it('hands a fling to the spring and leaves interior wheel travel and zoom native', () => {
    const { api } = setup()
    act(() => { api.add({ title: '一' }); api.add({ title: '二' }) })
    const region = screen.getByRole('region'), row = screen.getByText('二')
    fireEvent.click(row)
    Object.defineProperties(region, { scrollHeight: { value: 800 }, clientHeight: { value: 400 } })
    const pull = () => parseFloat(region.style.getPropertyValue('--eu-toast-pull') || '0')
    vi.useFakeTimers()
    try {
      region.scrollTop = -80
      for (const [type, y, ms] of [['pointerDown', 145, 0], ['pointerMove', 85, 30], ['pointerUp', 85, 33]] as const) {
        const event = createEvent[type](row, { clientY: y, pointerType: 'touch', pointerId: 2, isPrimary: true, button: 0 })
        Object.defineProperty(event, 'timeStamp', { value: 1000 + ms })
        fireEvent(row, event)
      }
      expect(region.scrollTop).toBe(-20)
      expect(pull()).toBe(0)
      act(() => vi.advanceTimersByTime(60))
      expect(pull()).toBeLessThan(0)
      act(() => vi.advanceTimersByTime(700))
      expect(pull()).toBe(0)
      expect(fireEvent.wheel(row, { deltaY: 90, ctrlKey: true })).toBe(true)
      expect(fireEvent.wheel(row, { deltaY: -90 })).toBe(true)
      expect(fireEvent.wheel(row, { deltaY: 90 })).toBe(false)
      expect(pull()).toBeLessThan(0)
      act(() => vi.advanceTimersByTime(800))
      expect(pull()).toBe(0)
    } finally { vi.useRealTimers() }
  })

  it.each([[-1, false], [1, false], [-1, true], [1, true]] as const)('projects recent velocity without mistaking a pause or retreat for a flick (%i, shared timestamps %s)', async (direction, shared) => {
    const { api } = setup()
    const onClose = vi.fn()
    act(() => { api.add({ title: '通知', onClose }) })
    const row = screen.getByRole('dialog', { name: '通知' })
    Object.defineProperty(row, 'offsetWidth', { value: 368 })
    function stroke(points: [number, number][]) {
      points.forEach(([dx, ms], i) => {
        const name = i === 0 ? 'pointerDown' : i === points.length - 1 ? 'pointerUp' : 'pointerMove'
        const event = createEvent[name](row, {
          clientX: 180 + dx * direction, clientY: 30, pointerId: 1, isPrimary: true, button: 0,
        })
        Object.defineProperty(event, 'timeStamp', { value: 1000 + ms })
        fireEvent(row, event)
      })
    }
    stroke([[0, 0], [22, 18], [22, 20]]) // too little travel
    stroke([[0, 0], [20, 140], [52, 310]]) // slow
    stroke([[0, 0], [52, 38], [52, 165]]) // paused
    stroke([[0, 0], [52, 38], [54, 160], [55, 165]]) // jitter after a pause
    stroke([[0, 0], [40, 120], [61, 192], [62, 195]]) // no jump at the old speed cutoff
    stroke([[0, 0], [88, 450], [88, 540]]) // stopped just below 24%
    stroke([[0, 0], [145, 90], [108, 126], [108, 132]]) // moving back above the distance threshold
    stroke([[0, 0], [145, 90], [120, 126], [108, 126], [108, 132]]) // two samples in the reversal share a timestamp
    expect(onClose).not.toHaveBeenCalled()
    expect(row).not.toHaveAttribute('data-eu-pressed')
    // A short flick after a hold, including a move and release in the same tick.
    stroke([[0, 0], [7, 510], [29, 530], [shared ? 45 : 52, 550], [52, shared ? 550 : 555]])
    await waitFor(() => expect(row).not.toBeInTheDocument())
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('limits visible notifications, reveals queued items and supports closing all', async () => {
    const { api } = setup(1)
    act(() => {
      api.add({ id: 'older', title: '稍早' })
      api.add({ id: 'newer', title: '刚刚' })
    })
    const older = screen.getByText('稍早').closest('.eu-toast')
    expect(older).toHaveAttribute('inert')
    expect(older).toHaveAttribute('data-limited')
    const current = screen.getByRole('dialog', { name: '刚刚' })
    await userEvent.click(within(current).getByRole('button', { name: '关闭通知' }))
    await waitFor(() => expect(current).not.toBeInTheDocument())
    expect(older).not.toHaveAttribute('inert')
    act(() => api.close())
    await waitFor(() => expect(older).not.toBeInTheDocument())
    expect(screen.getByRole('region')).toHaveAttribute('aria-live', 'polite')
  })

  it('keeps a single pending message and passes the original result and rejection through', async () => {
    const { api } = setup()
    const messages = { loading: '正在保存', success: (count: number) => '已保存 ' + count, error: '保存失败' }
    let resolve!: (value: number) => void
    let promise!: Promise<number>
    act(() => { promise = api.promise(new Promise<number>(done => { resolve = done }), messages) })
    const pending = screen.getByRole('dialog', { name: '正在保存' })
    await act(async () => { resolve(7); expect(await promise).toBe(7) })
    expect(screen.getByRole('dialog', { name: '已保存 7' })).toBe(pending)
    expect(pending).toHaveAttribute('data-tone', 'success')
    const failure = new Error('离线')
    await act(async () => {
      await expect(api.promise(Promise.reject(failure), messages)).rejects.toBe(failure)
    })
    expect(screen.getByRole('dialog', { name: '保存失败' })).toHaveAttribute('data-tone', 'danger')
  })

  it('keeps the assertive announcement and focus guards inside the accessible portal layer', async () => {
    const { api } = setup()
    act(() => { api.add({ id: 'urgent', title: '同步失败', tone: 'danger', priority: 'high', description: '请重试' }) })
    const region = screen.getByRole('region')
    const layer = region.closest('[data-react-aria-top-layer]')
    expect(layer).toContainElement(screen.getByRole('alert'))
    expect(screen.getByRole('alert')).toHaveTextContent('同步失败请重试')
    act(() => api.update('urgent', { title: '同步完成', tone: 'success', description: undefined, priority: 'low' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('dialog', { name: '同步完成' })).not.toHaveAccessibleDescription()
  })

  it('restarts a replacement timer, never expires a pending message and ignores duplicate closes', () => {
    const { api } = setup(3, 1000), onClose = vi.fn()
    vi.useFakeTimers()
    try {
      act(() => { api.add({ id: 'one', title: '加载中', tone: 'loading', onClose }) })
      act(() => vi.advanceTimersByTime(5000))
      expect(onClose).not.toHaveBeenCalled()
      act(() => api.update('one', { tone: 'success', title: '好了' }))
      act(() => vi.advanceTimersByTime(850))
      act(() => { api.add({ id: 'one', title: '又一条', onClose }) })
      act(() => vi.advanceTimersByTime(200))
      expect(onClose).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(850))
      act(() => { api.close('one'); api.close() })
      expect(onClose).toHaveBeenCalledOnce()
    } finally { vi.useRealTimers() }
  })

  it('does not resurrect a dismissed task after a late resolution', async () => {
    const { api } = setup()
    let done!: (value: string) => void
    act(() => {
      void api.promise(new Promise<string>(resolve => { done = resolve }),
        { loading: '正在同步', success: '同步完成', error: '同步失败' })
    })
    const pending = screen.getByRole('dialog')
    act(() => api.close())
    await act(async () => { done('ok') })
    await waitFor(() => expect(pending).not.toBeInTheDocument())
    expect(screen.queryByText('同步完成')).toBeNull()
  })

  it('gives a hovered card a full new timeout on leave and respects persistent messages', () => {
    const { api } = setup(3, 1000)
    const closed = vi.fn(), persistent = vi.fn()
    vi.useFakeTimers()
    try {
      act(() => {
        api.add({ title: '保留', timeout: 0, onClose: persistent })
        api.add({ title: '限时', timeout: 1500, onClose: closed })
      })
      act(() => vi.advanceTimersByTime(1350))
      const card = screen.getByRole('dialog', { name: '限时' })
      fireEvent.mouseOver(card)
      act(() => vi.advanceTimersByTime(2000))
      fireEvent.mouseOut(card)
      act(() => vi.advanceTimersByTime(1400))
      expect(closed).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(110))
      expect(closed).toHaveBeenCalledOnce()
      const pinned = screen.getByRole('dialog', { name: '保留' })
      fireEvent.mouseOver(pinned)
      fireEvent.mouseOut(pinned)
      act(() => vi.advanceTimersByTime(2000))
      expect(persistent).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
  })

  it('only remembers finished text when enabled and never revives older actions', () => {
    const useHistory = glass ? useGlassToastHistory : useToastHistory
    let api!: ToastApi
    let records!: ReturnType<typeof useHistory>
    function Log() {
      api = useMessages()
      records = useHistory()
      return null
    }
    const queue = (historyLimit?: number) => <Queue glass={glass} historyLimit={historyLimit}><Log /></Queue>
    const view = render(queue())
    act(() => { api.add({ id: 'old', title: '常驻' }) })
    expect(records).toEqual([])
    view.rerender(queue(2))
    act(() => { api.add({ id: 'sync', title: '进行中', tone: 'loading' }) })
    expect(records.map(item => item.title)).toEqual(['常驻'])
    act(() => api.update('sync', { title: '完成', tone: 'success', action: { label: '撤销', onPress: vi.fn() } }))
    expect(records[0]).toMatchObject({ title: '完成', tone: 'success', time: expect.any(Number) })
    expect(records[0]).not.toHaveProperty('action')
    act(() => { api.add({ id: 'new', title: '收藏' }) })
    act(() => api.close('new'))
    expect(records.map(item => item.title)).toEqual(['收藏', '完成'])
    act(() => api.update('sync', { title: '完成 2 项' }))
    expect(records.map(item => item.title)).toEqual(['完成 2 项', '收藏'])
    act(() => api.close())
    expect(records).toHaveLength(2)
    view.rerender(queue(0))
    expect(records).toEqual([])
  })

  it('retains messages by age, including bursts, independently of the active stack', () => {
    const useHistory = glass ? useGlassToastHistory : useToastHistory
    let api!: ToastApi
    let records!: ReturnType<typeof useHistory>
    function Log() {
      api = useMessages()
      records = useHistory()
      return null
    }
    vi.useFakeTimers()
    try {
      render(<Queue glass={glass} historyDuration={1500}><Log /></Queue>)
      act(() => {
        for (let i = 0; i < 14; i++) api.add({ id: String(i), title: '第' + i + '条' })
      })
      expect(records).toHaveLength(14)
      const front = screen.getByRole('dialog', { name: '第13条' })
      const stack = screen.getByRole('region')
      fireEvent.mouseOver(front)
      expect(stack).not.toHaveAttribute('data-eu-open')
      expect(within(front).getAllByRole('button')).toEqual([within(front).getByRole('button', { name: '关闭通知' })])
      fireEvent.click(within(front).getByText('第13条'))
      expect(stack).toHaveAttribute('data-eu-open')
      expect(stack.querySelectorAll('.eu-toast:not([inert])')).toHaveLength(14)
      expect(within(front).getAllByRole('button')).toHaveLength(1)
      fireEvent.click(within(front).getByText('第13条'))
      expect(stack).not.toHaveAttribute('data-eu-open')
      fireEvent.keyDown(front, { key: 'Enter' })
      expect(stack).toHaveAttribute('data-eu-open')
      fireEvent.keyDown(front, { key: 'Escape' })
      expect(stack).not.toHaveAttribute('data-eu-open')
      expect(front).not.toHaveAttribute('data-ending-style')
      act(() => vi.advanceTimersByTime(1100))
      act(() => api.update('9', { title: '已更新' }))
      act(() => vi.advanceTimersByTime(410))
      expect(records.map(item => item.title)).toEqual(['已更新'])
      act(() => vi.advanceTimersByTime(1100))
      expect(records).toHaveLength(0)
      fireEvent.mouseOver(front)
      expect(records).toHaveLength(0)
      expect(stack.querySelectorAll('.eu-toast')).toHaveLength(14)
    } finally { vi.useRealTimers() }
  })

  it('retains the oldest history deadline across appends and wakes after a long delay', () => {
    const useHistory = glass ? useGlassToastHistory : useToastHistory
    let api!: ToastApi, records!: ReturnType<typeof useHistory>
    function Log() {
      api = useMessages()
      records = useHistory()
      return null
    }
    vi.useFakeTimers()
    try {
      const duration = 2_147_483_647 + 1000
      render(<Queue glass={glass} historyDuration={duration}><Log /></Queue>)
      act(() => { api.add({ title: '旧消息' }) })
      const listen = vi.spyOn(document, 'addEventListener')
      act(() => vi.advanceTimersByTime(500))
      act(() => { api.add({ title: '新消息' }) })
      expect(listen.mock.calls.filter(([type]) => type === 'visibilitychange')).toHaveLength(0)
      act(() => vi.advanceTimersByTime(duration - 501))
      expect(records).toHaveLength(2)
      act(() => vi.advanceTimersByTime(1))
      expect(records.map(item => item.title)).toEqual(['新消息'])
      act(() => vi.advanceTimersByTime(500))
      expect(records).toHaveLength(0)
    } finally { vi.useRealTimers() }
  })

  it('keeps a long stack readable while touch scrolling until an outside tap', () => {
    const { api } = setup(undefined, 1500)
    const closed = vi.fn()
    vi.useFakeTimers()
    try {
      act(() => {
        api.add({ title: '第一条', onClose: closed })
        api.add({ title: '第二条', onClose: closed })
      })
      const region = screen.getByRole('region')
      fireEvent.click(screen.getByText('第二条'))
      Object.defineProperties(region, { scrollHeight: { value: 900 }, clientHeight: { value: 400 } })
      const touch = { pointerType: 'touch', pointerId: 1, button: 0 }
      const row = screen.getByText('第一条')
      fireEvent.pointerDown(row, touch)
      act(() => vi.advanceTimersByTime(1600))
      expect(closed).not.toHaveBeenCalled()
      fireEvent.pointerCancel(row, touch)
      fireEvent.pointerDown(document.body, touch)
      act(() => vi.advanceTimersByTime(1600))
      expect(closed).toHaveBeenCalledTimes(2)
    } finally { vi.useRealTimers() }
  })

  it('pauses on hover, resumes on leave, and stops work on unmount', async () => {
    const { api, view } = setup(3, 1000)
    const closed = vi.fn()
    vi.useFakeTimers()
    try {
      act(() => { api.add({ title: '已导出', onClose: closed }) })
      const region = screen.getByRole('region')
      fireEvent.mouseOver(region)
      act(() => vi.advanceTimersByTime(1400))
      expect(closed).not.toHaveBeenCalled()
      fireEvent.mouseOut(region)
      act(() => vi.advanceTimersByTime(1200))
      expect(closed).toHaveBeenCalledOnce()
      act(() => { api.add({ title: '下一条', onClose: closed }) })
      view.unmount()
      act(() => vi.advanceTimersByTime(1200))
      expect(closed).toHaveBeenCalledOnce()
    } finally { vi.useRealTimers() }
  })
})

it('keeps sibling themes and same-named notifications independent, including mount-time messages', async () => {
  function Trigger({ title }: { title: string }) {
    const api = useToast()
    useEffect(() => { api.add({ id: 'a', title }) }, [api, title])
    return null
  }
  render(<><Queue glass={false}><Trigger title="一" /></Queue><Queue glass><Trigger title="二" /></Queue></>)
  const first = screen.getByRole('region', { name: '默认通知' })
  const second = screen.getByRole('region', { name: '玻璃通知' })
  expect(within(first).getByRole('dialog', { name: '一' })).toBeInTheDocument()
  await userEvent.click(within(first).getByRole('button', { name: '关闭通知' }))
  await waitFor(() => expect(within(first).queryByRole('dialog')).toBeNull())
  expect(within(second).getByRole('dialog', { name: '二' })).toBeInTheDocument()
})
