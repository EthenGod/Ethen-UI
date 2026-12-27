import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

  it.each([-1, 1])('projects recent velocity without mistaking a pause or retreat for a flick (%i)', async direction => {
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
    expect(onClose).not.toHaveBeenCalled()
    expect(row).not.toHaveAttribute('data-eu-pressed')
    stroke([[0, 0], [7, 510], [29, 530], [52, 550], [52, 555]]) // short flick after a hold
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
