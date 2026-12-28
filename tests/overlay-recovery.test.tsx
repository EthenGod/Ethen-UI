import { useLayoutEffect } from 'react'
import userEvent from '@testing-library/user-event'
import { act, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { finishInterruptedExit, followReplacements } from '../src/lib/overlay-exit.js'
import { Button, DialogPanel, Modal, Popover, TooltipGroup } from '../src/index.js'

// Keep the original transition alive until the closed DOM has committed,
// then interrupt it the way a host theme change would.
function transitions(node: HTMLElement) {
  let animation: { finished: Promise<void>, playState: string } | undefined
  function start() {
    let finish!: () => void, cancel!: () => void
    const finished = new Promise<void>((resolve, reject) => {
      finish = resolve
      cancel = () => reject(new Error('transition cancelled'))
    })
    const current = { finished, playState: 'running' }
    animation = current
    const end = (settle: () => void) => {
      if (animation === current) animation = undefined
      settle()
    }
    return { cancel: () => end(cancel), finish: () => end(finish) }
  }
  Object.defineProperty(node, 'getAnimations', { value: () =>
    animation && node.closest('[data-exiting]') ? [animation] : [] })
  return start
}

describe('interrupted exits', () => {
  it.each(['dialog', 'sheet', 'popover', 'wrapped'] as const)('keeps the lock through replacement of a %s exit', async kind => {
    const change = vi.fn()
    const overlay = (open: boolean) => kind === 'popover'
      ? <Popover isOpen={open} onOpenChange={change}><Button>打开</Button>
        <Popover.Content><Popover.Dialog aria-label="名称"><Button>选择</Button></Popover.Dialog></Popover.Content>
      </Popover>
      : kind === 'wrapped' ? <Modal.Backdrop isOpen={open} onOpenChange={change}>
        <div style={{ display: 'contents' }}><Modal.Container><Modal.Dialog aria-label="名称">
          <Button>选择</Button>
        </Modal.Dialog></Modal.Container></div>
      </Modal.Backdrop>
        : <DialogPanel title="名称" variant={kind} open={open} onOpenChange={change}><Button>选择</Button></DialogPanel>
    const view = render(overlay(true))
    const dialog = await screen.findByRole('dialog')
    const shell = dialog.closest<HTMLElement>('.modal__backdrop, .drawer__backdrop, .popover')!
    const panel = dialog.closest<HTMLElement>('.modal__container, .drawer__content') ?? shell
    const start = transitions(panel)
    const first = start()
    await act(async () => view.rerender(overlay(false)))
    expect(shell).toHaveAttribute('data-exiting')
    const replacement = start()
    await act(async () => first.cancel())
    expect(dialog).toBeInTheDocument()
    expect(document.documentElement.style.overflow).toBe('hidden')
    await act(async () => replacement.finish())
    await waitFor(() => expect(shell).not.toBeInTheDocument())
    expect(document.documentElement.style.overflow).not.toBe('hidden')
    expect(change).not.toHaveBeenCalled()
  })

  it('holds a cancelled panel until the host exit callback resolves', async () => {
    let complete!: () => void
    const closing = new Promise<void>(resolve => { complete = resolve })
    const onExit = vi.fn(() => closing)
    const panel = (open: boolean) => <Modal.Backdrop isOpen={open} onExit={onExit}>
      <Modal.Container><Modal.Dialog aria-label="照片">照片</Modal.Dialog></Modal.Container>
    </Modal.Backdrop>
    const view = render(panel(true))
    const dialog = await screen.findByRole('dialog')
    transitions(dialog.closest<HTMLElement>('.modal__backdrop')!)
    const animation = transitions(dialog.closest<HTMLElement>('.modal__container')!)()
    await act(async () => view.rerender(panel(false)))
    await act(async () => animation.cancel())
    expect(onExit).toHaveBeenCalledOnce()
    expect(dialog).toBeInTheDocument()
    expect(document.documentElement.style.overflow).toBe('hidden')
    await act(async () => complete())
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(document.documentElement.style.overflow).not.toBe('hidden')
  })

  it('releases the page if the exit loses its external portal target', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const overlay = (open: boolean) => <Popover isOpen={open}>
      <Button>选择</Button>
      <Popover.Content UNSTABLE_portalContainer={host}><Popover.Dialog aria-label="筛选">照片</Popover.Dialog></Popover.Content>
    </Popover>
    try {
      const view = render(overlay(true))
      const shell = screen.getByText('照片').closest<HTMLElement>('.popover')!
      const exit = transitions(shell)()
      await act(async () => view.rerender(overlay(false)))
      expect(host.contains(shell)).toBe(true)
      host.remove()
      await act(async () => exit.cancel())
      await waitFor(() => expect(host.contains(shell)).toBe(false))
      expect(document.documentElement.style.overflow).not.toBe('hidden')
    } finally { host.remove() }
  })

  it('waits for the replacement transition but not a new infinite animation', async () => {
    const cancelled = { finished: Promise.reject(new Error('cancelled')) } as Animation
    const decoration = {
      finished: new Promise(() => {}),
      effect: { getComputedTiming: () => ({ endTime: Infinity }) },
    } as Animation
    const next = { finished: Promise.resolve(cancelled) } as Animation
    const result = followReplacements([cancelled], () => [decoration, next], () => true)
    await expect(result).resolves.toBe(true)
  })

  it('tracks a portal in its own document without waiting for a scroll timeline', async () => {
    const frame = document.body.appendChild(document.createElement('iframe'))
    const shell = frame.contentDocument!.createElement('div')
    const release = vi.fn()
    class FrameTimeline {}
    Object.defineProperty(frame.contentWindow!, 'DocumentTimeline', { value: FrameTimeline })
    vi.stubGlobal('DocumentTimeline', class {})
    try {
      shell.setAttribute('data-exiting', '')
      const scroll = { playState: 'running', timeline: {}, finished: new Promise(() => {}) }
      const original = { playState: 'running', timeline: new FrameTimeline(),
        finished: Promise.reject(new Error('transition replaced')) }
      void original.finished.catch(() => {})
      const read = vi.fn().mockReturnValueOnce([original, scroll]).mockReturnValue([scroll])
      Object.defineProperty(shell, 'getAnimations', { value: read })
      await finishInterruptedExit(shell, () => true, release)
      expect(read).toHaveBeenCalledTimes(2)
      expect(release).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
      frame.remove()
    }
  })

  it.each([
    { playbackRate: 1, endTime: Infinity },
    { playbackRate: 0, endTime: 120 },
  ])('skips a non-advancing decoration at $playbackRate× with end time $endTime', async ({ playbackRate, endTime }) => {
    const decoration = {
      playbackRate, playState: 'running', finished: new Promise(() => {}),
      effect: { getComputedTiming: () => ({ endTime }) },
    } as Animation
    let finish!: (animation: Animation) => void
    const end = new Promise<Animation>(resolve => { finish = resolve })
    const exit = { finished: end } as Animation
    const done = vi.fn()
    const result = followReplacements([decoration, exit], () => [decoration], () => true).then(done)
    await Promise.resolve()
    expect(done).not.toHaveBeenCalled()
    finish(exit)
    await result
    expect(done).toHaveBeenCalledWith(true)
  })

  it('catches cancellation in the host layout effect before mutation observers run', async () => {
    let cancel: (() => void) | undefined
    function Parent({ open }: { open: boolean }) {
      useLayoutEffect(() => { if (!open) cancel?.() }, [open])
      return <Popover isOpen={open}>
        <Button>选择</Button>
        <Popover.Content><Popover.Dialog aria-label="筛选">照片</Popover.Dialog></Popover.Content>
      </Popover>
    }
    const view = render(<Parent open />)
    const shell = screen.getByText('照片').closest<HTMLElement>('.popover')!
    const start = transitions(shell)
    const active = start()
    cancel = active.cancel
    view.rerender(<Parent open={false} />)
    await waitFor(() => expect(shell).not.toBeInTheDocument())
    expect(document.documentElement.style.overflow).not.toBe('hidden')
  })

  it.each([true, false])('respects a host holding an exit (from start=%s)', async fromStart => {
    const overlay = (open: boolean, hold = false) => <Popover isOpen={open}>
      <Button>选择</Button>
      <Popover.Content isExiting={hold}><Popover.Dialog aria-label="筛选">照片</Popover.Dialog></Popover.Content>
    </Popover>
    const view = render(overlay(true))
    const shell = screen.getByText('照片').closest<HTMLElement>('.popover')!
    const start = transitions(shell)
    const first = start()
    await act(async () => view.rerender(overlay(false, fromStart)))
    const second = start()
    await act(async () => first.cancel())
    view.rerender(overlay(false, true))
    await act(async () => second.finish())
    expect(shell).toBeInTheDocument()
    expect(screen.getByText('照片').closest('.popover')).toBe(shell)
    view.rerender(overlay(false))
    await waitFor(() => expect(shell).not.toBeInTheDocument())
  })

  it.each([true, false])('retains keyboard tooltip associations after a cancelled exit (group=%s)', async group => {
    const user = userEvent.setup()
    const hint = <TooltipGroup.Item label="查看影集"><Button>提示</Button></TooltipGroup.Item>
    render(group ? <TooltipGroup>{hint}</TooltipGroup> : hint)
    await user.tab()
    const trigger = screen.getByRole('button')
    const bubble = await screen.findByRole('tooltip')
    expect(trigger).toHaveAccessibleDescription('查看影集')
    const start = transitions(bubble)
    const first = start()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(bubble).toHaveAttribute('data-exiting'))
    const replacement = start()
    await act(async () => first.cancel())
    expect(bubble).toBeInTheDocument()
    await act(async () => replacement.finish())
    await waitFor(() => expect(bubble).not.toBeInTheDocument())
    expect(trigger).not.toHaveAttribute('aria-describedby')
    expect(trigger).toHaveFocus()
    await user.tab()
    await user.tab()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('查看影集')
    expect(trigger).toHaveAccessibleDescription('查看影集')
  })

  it('retains the same content on a reopen and ignores the outdated completion', async () => {
    const overlay = (open: boolean) => <Popover isOpen={open}>
      <Button>打开</Button>
      <Popover.Content ref={() => {}}><Popover.Dialog aria-label="颜色"><Button>蓝色</Button></Popover.Dialog></Popover.Content>
    </Popover>
    const view = render(overlay(true))
    const button = screen.getByText('蓝色')
    const shell = button.closest<HTMLElement>('.popover')!
    const start = transitions(shell)
    const first = start()
    await act(async () => view.rerender(overlay(false)))
    const second = start()
    await act(async () => first.cancel())
    view.rerender(overlay(true))
    expect(shell).not.toHaveAttribute('data-exiting')
    await act(async () => second.finish())
    expect(screen.getByText('蓝色')).toBe(button)
    expect(document.documentElement.style.overflow).toBe('hidden')
    view.rerender(overlay(false))
    await waitFor(() => expect(shell).not.toBeInTheDocument())
  })
})
