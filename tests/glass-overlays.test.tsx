import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { GlassButton, GlassDialog, GlassTheme } from '../src/glass/index.js'

type PendingAnimation = Animation & { complete: () => void }

function pendingAnimation(target: HTMLElement, running = false): PendingAnimation {
  let resolve!: () => void, reject!: () => void
  const animation = {
    pending: !running,
    playState: (running ? 'running' : 'idle') as AnimationPlayState,
    effect: { target },
    finished: new Promise<Animation>((done, fail) => {
      resolve = () => done(animation as unknown as Animation)
      reject = () => fail(new DOMException('Interrupted', 'AbortError'))
    }),
    cancel() { animation.pending = false; animation.playState = 'idle'; reject() },
    complete() { animation.pending = false; animation.playState = 'finished'; resolve() },
  }
  return animation as unknown as PendingAnimation
}

function installPendingExits(available: () => boolean = () => true, running = false) {
  const active = new Map<HTMLElement, PendingAnimation>()
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'getAnimations')
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value(this: HTMLElement) {
      if (!available() || !this.matches('.eu-glass-overlay[data-exiting] > .eu-glass-shade, .dk-dialog[data-exiting]')) return []
      if (!active.has(this)) active.set(this, pendingAnimation(this, running))
      return [active.get(this)!]
    },
  })
  return {
    active,
    restore() {
      if (original) Object.defineProperty(Element.prototype, 'getAnimations', original)
      else delete (Element.prototype as Partial<Element>).getAnimations
    },
  }
}

describe('glass overlay lifecycle', () => {
  it('closes only the entering child when Escape reaches its trigger before dialog focus', async () => {
    const user = userEvent.setup()
    const parent = vi.fn(), child = vi.fn()
    render(<GlassTheme effects={false}>
      <GlassDialog trigger="打开归档" title="归档详情" onOpenChange={parent}>
        <GlassDialog trigger="查看信息" title="信息" onOpenChange={child} />
      </GlassDialog>
    </GlassTheme>)
    await user.click(screen.getByRole('button', { name: '打开归档' }))
    const trigger = screen.getByRole('button', { name: '查看信息' })
    // Emulate delayed virtual focus without waiting on a particular transition.
    const focus = HTMLElement.prototype.focus
    const deferred = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options) {
      if (!this.matches('[role="dialog"]')) focus.call(this, options)
    })
    try {
      await user.click(trigger)
      expect(trigger).toHaveFocus()
      expect(screen.getByRole('dialog', { name: '信息' })).toBeInTheDocument()
      fireEvent.keyDown(trigger, { key: 'Escape', isComposing: true })
      expect(child.mock.calls).toEqual([[true]])
      await user.keyboard('{Escape}')
      expect(child.mock.calls).toEqual([[true], [false]])
      expect(parent.mock.calls).toEqual([[true]])
    } finally { deferred.mockRestore() }
    await waitFor(() => expect(trigger).toHaveFocus())
    await user.keyboard('{Escape}')
    expect(parent.mock.calls).toEqual([[true], [false]])
  })

  it('keeps a parent dialog open and returns focus to its trigger after a nested exit', async () => {
    const user = userEvent.setup()
    const native = installPendingExits()
    const onParentChange = vi.fn()
    try {
      render(<GlassTheme effects={false}>
        <GlassDialog trigger="打开归档" title="归档详情" onOpenChange={onParentChange}>
          <GlassDialog trigger="确认交付" title="确认交付影像">
            <GlassButton slot="close">完成</GlassButton>
          </GlassDialog>
        </GlassDialog>
      </GlassTheme>)
      const outer = screen.getByRole('button', { name: '打开归档' })
      await user.click(outer)
      const panel = screen.getByRole('dialog', { name: '归档详情' })
      const inner = screen.getByRole('button', { name: '确认交付' })
      await user.click(inner)
      const done = screen.getByRole('button', { name: '完成' })
      act(() => done.focus())
      await user.keyboard('{Escape}')
      await waitFor(() => expect(done).not.toHaveFocus())
      expect(done).toBeInTheDocument()
      // Press where the child is still visible. Its portal is separate from
      // the parent's DOM, but this isn't a dismissal of the parent.
      const surface = done.closest('.eu-glass-overlay')!
      fireEvent.pointerDown(surface, { button: 0 })
      fireEvent.pointerUp(surface, { button: 0 })
      fireEvent.click(surface)
      expect(onParentChange.mock.calls).toEqual([[true]])
      // React Aria may retry the outer dialog's initial focus during this exit.
      // Exercise the actual condition without depending on a particular delay.
      act(() => { if (document.activeElement === document.body) panel.focus() })
      await act(async () => { for (const animation of native.active.values()) animation.complete() })
      await waitFor(() => expect(done).not.toBeInTheDocument())
      await waitFor(() => expect(inner).toHaveFocus())
      expect(document.documentElement.style.overflow).toBe('hidden')
      await user.keyboard('{Escape}')
      await act(async () => { for (const animation of native.active.values()) animation.complete() })
      await waitFor(() => expect(outer).toHaveFocus())
      expect(onParentChange.mock.calls).toEqual([[true], [false]])
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })

  it('places a dialog in the chosen glass host outside its trigger subtree', async () => {
    const user = userEvent.setup()
    function Example() {
      const [host, setHost] = useState<HTMLDivElement | null>(null)
      return <GlassTheme effects={false}><div ref={setHost} data-testid="glass-host" />
        <div style={{ transform: 'translateZ(0)' }}><GlassDialog portalContainer={host} trigger="检查" title="Project" closeLabel="Close " /></div>
      </GlassTheme>
    }
    render(<Example />)
    await user.click(screen.getByRole('button', { name: '检查' }))
    expect(screen.getByTestId('glass-host')).toContainElement(screen.getByRole('dialog', { name: 'Project' }))
    await user.click(screen.getByRole('button', { name: 'Close Project' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('supports an external trigger and restores its focus after controlled dismissal', async () => {
    const user = userEvent.setup()
    const changed = vi.fn()
    function Inspector() {
      const [open, setOpen] = useState(false)
      return <GlassTheme effects={false} motion="reduced">
        <GlassButton onPress={() => setOpen(true)}>查看组件</GlassButton>
        <GlassDialog open={open} onOpenChange={next => { changed(next); setOpen(next) }}
          title="按钮" description="组件详情" className="inspector-size" hideFooter closeButtonLabel="关闭组件详情">
          <p>实际组件与属性说明</p>
        </GlassDialog>
      </GlassTheme>
    }
    render(<Inspector />)
    expect(document.documentElement.style.overflow).not.toBe('hidden')
    const trigger = screen.getByRole('button', { name: '查看组件' })
    expect(screen.getAllByRole('button')).toHaveLength(1)
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: '按钮' })
    expect(dialog).toHaveAccessibleDescription('组件详情')
    expect(dialog.closest('.dk-dialog')).toHaveClass('inspector-size')
    expect(dialog.querySelector('.dk-dialog-actions')).toBeNull()
    expect(document.documentElement.style.overflow).toBe('hidden')
    await user.click(screen.getByRole('button', { name: '关闭组件详情' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(changed).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(document.documentElement.style.overflow).not.toBe('hidden')
  })

  it('retains both pending native exit animations and the scroll lock until the last one finishes', async () => {
    const native = installPendingExits()
    const user = userEvent.setup()
    try {
      render(<GlassTheme effects={false}><GlassDialog trigger="打开抽屉" title="设置" variant="sheet">内容</GlassDialog></GlassTheme>)
      const trigger = screen.getByRole('button', { name: '打开抽屉' })
      await user.click(trigger)
      const dialog = screen.getByRole('dialog', { name: '设置' })
      const material = dialog.closest<HTMLElement>('.dk-dialog')!
      await user.keyboard('{Escape}')
      const shade = material.parentElement!.querySelector<HTMLElement>('.eu-glass-shade')!
      expect(native.active.size).toBe(2)
      expect(material).toHaveAttribute('data-exiting', 'true')
      expect(dialog).toBeInTheDocument()
      expect(document.documentElement.style.overflow).toBe('hidden')
      expect(material.style.opacity).not.toBe('0')
      await act(async () => { native.active.get(shade)!.complete() })
      expect(dialog).toBeInTheDocument()
      expect(document.documentElement.style.overflow).toBe('hidden')
      await act(async () => { native.active.get(material)!.complete() })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(trigger).toHaveFocus())
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })

  it('releases a cancelled exit when its external portal host is removed', async () => {
    const native = installPendingExits(undefined, true)
    const host = document.createElement('div')
    document.body.append(host)
    const tree = (open: boolean) => <GlassTheme effects={false}>
      <GlassDialog title="预览" open={open} portalContainer={host} />
    </GlassTheme>
    try {
      const view = render(tree(true))
      const material = host.querySelector<HTMLElement>('.dk-dialog')!
      const shade = host.querySelector<HTMLElement>('.eu-glass-shade')!
      view.rerender(tree(false))
      host.remove()
      await act(async () => {
        native.active.get(material)!.cancel()
        native.active.get(shade)!.complete()
      })
      await waitFor(() => expect(host.contains(material)).toBe(false))
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { host.remove(); native.restore() }
  })

  it.each(['pending', 'running'])('keeps the lock until a replaced %s exit finishes on the same surface', async state => {
    const native = installPendingExits(undefined, state === 'running')
    const tree = (open: boolean) => <GlassTheme effects={false}><GlassDialog title="预览" open={open} /></GlassTheme>
    try {
      const view = render(tree(true))
      const dialog = screen.getByRole('dialog', { name: '预览' })
      const material = dialog.closest<HTMLElement>('.dk-dialog')!
      const shade = material.parentElement!.querySelector<HTMLElement>('.eu-glass-shade')!
      view.rerender(tree(false))
      const replacement = pendingAnimation(material)
      await act(async () => {
        native.active.get(material)!.cancel()
        native.active.set(material, replacement)
        native.active.get(shade)!.complete()
      })
      expect(dialog).toBeInTheDocument()
      expect(document.documentElement.style.overflow).toBe('hidden')
      await act(async () => replacement.complete())
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })

  it('ignores a previous exit finishing after a controlled reopen and closes the next cycle', async () => {
    const native = installPendingExits()
    const tree = (open: boolean) => <GlassTheme effects={false}><GlassDialog open={open} onOpenChange={() => {}} title="预览">内容</GlassDialog></GlassTheme>
    try {
      const view = render(tree(true))
      view.rerender(tree(false))
      const firstExit = [...native.active.values()]
      expect(firstExit).toHaveLength(2)
      view.rerender(tree(true))
      await act(async () => { firstExit.forEach(animation => animation.complete()) })
      const dialog = screen.getByRole('dialog', { name: '预览' })
      expect(dialog.closest('.dk-dialog')).not.toHaveAttribute('data-exiting')
      expect(document.documentElement.style.overflow).toBe('hidden')
      native.active.clear()
      view.rerender(tree(false))
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await act(async () => { native.active.forEach(animation => animation.complete()) })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })

  it('releases the old input on exit and resumes its draft on reversal', async () => {
    const native = installPendingExits()
    const tree = (open: boolean) => <GlassTheme effects={false}>
      <GlassDialog open={open} onOpenChange={() => {}} title="新建影集">
        <input aria-label="标题" defaultValue="初夏" />
      </GlassDialog>
    </GlassTheme>
    try {
      const view = render(tree(true))
      const title = await screen.findByRole('textbox', { name: '标题' })
      act(() => title.focus())
      fireEvent.change(title, { target: { value: '初夏的海' } })
      view.rerender(tree(false))
      await waitFor(() => expect(title).not.toHaveFocus())
      expect(document.documentElement.style.overflow).toBe('hidden')
      view.rerender(tree(true))
      await waitFor(() => expect(title).toHaveFocus())
      expect(title).toHaveValue('初夏的海')
      view.rerender(tree(false))
      await waitFor(() => expect(title).not.toHaveFocus())
      view.unmount()
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })

  it('releases the lock and pending completion when an exiting owner is unmounted', async () => {
    const native = installPendingExits()
    try {
      const view = render(<GlassTheme effects={false}><GlassDialog title="临时预览" open /></GlassTheme>)
      view.rerender(<GlassTheme effects={false}><GlassDialog title="临时预览" open={false} /></GlassTheme>)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      view.unmount()
      expect(document.documentElement.style.overflow).not.toBe('hidden')
      await act(async () => { native.active.forEach(animation => animation.complete()) })
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally { native.restore() }
  })

  it('waits for a styled exit first exposed by the browser on the next frame', async () => {
    let available = false
    const native = installPendingExits(() => available)
    const frames = new Map<number, FrameRequestCallback>()
    let nextFrame = 0
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++nextFrame, callback)
      return nextFrame
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id) })
    const getStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
      const style = getStyle(element)
      if (!element.matches('.eu-glass-overlay[data-exiting] > .eu-glass-shade, .dk-dialog[data-exiting]')) return style
      return new Proxy(style, { get(target, property) {
        if (property === 'animationName') return 'native-exit'
        if (property === 'animationDuration') return '160ms'
        if (property === 'animationDelay') return '0ms'
        return Reflect.get(target, property, target)
      } })
    })
    try {
      const view = render(<GlassTheme effects={false}><GlassDialog title="延后动画" open /></GlassTheme>)
      view.rerender(<GlassTheme effects={false}><GlassDialog title="延后动画" open={false} /></GlassTheme>)
      expect(native.active.size).toBe(0)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(document.documentElement.style.overflow).toBe('hidden')
      await act(async () => {
        available = true
        const callbacks = [...frames.values()]
        frames.clear()
        callbacks.forEach(callback => callback(performance.now()))
      })
      expect(native.active.size).toBe(2)
      await act(async () => { native.active.forEach(animation => animation.complete()) })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { native.restore() }
  })
})
