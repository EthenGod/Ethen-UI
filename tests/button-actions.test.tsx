import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dialog, DialogTrigger, Popover } from 'react-aria-components'
import { ButtonContext } from 'react-aria-components/Button'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button, ButtonGroup, ToggleField } from '../src/index.js'
import { GlassButton, GlassSwitch } from '../src/glass/index.js'

describe.each(['default', 'glass'])('%s button during a key press', skin => {
  it.each(['Space', 'Enter'])('releases %s without activating and allows the next press', async code => {
    const user = userEvent.setup()
    const ref = createRef<HTMLButtonElement>()
    const events = {
      ref, onPress: vi.fn(), onClick: vi.fn(), onPressUp: vi.fn(),
      onPressEnd: vi.fn(), onPressChange: vi.fn(),
    }
    const control = (busy: boolean) => skin === 'default'
      ? <ButtonGroup size="sm"><Button.Root {...events} isPending={busy}>归档</Button.Root></ButtonGroup>
      : <GlassButton {...events} pending={busy}>归档</GlassButton>
    const view = render(control(false))
    const action = screen.getByRole('button', { name: '归档' })
    await user.tab()
    expect(action).toHaveFocus()
    await user.keyboard('[' + code + '>]')
    expect(action).toHaveAttribute('data-pressed')
    view.rerender(control(true))
    await user.keyboard('[/' + code + ']')
    expect(ref.current).toBe(action)
    expect(action).toHaveFocus()
    expect(action).toHaveAttribute('aria-disabled', 'true')
    expect(events.onPressEnd).toHaveBeenCalledTimes(1)
    expect(events.onPressChange.mock.calls).toEqual([[true], [false]])
    for (const event of [events.onPress, events.onClick, events.onPressUp]) expect(event).not.toHaveBeenCalled()
    view.rerender(control(false))
    await user.keyboard('[' + code + ']')
    expect(events.onPress).toHaveBeenCalledTimes(1)
    expect(events.onClick).toHaveBeenCalledTimes(1)
    expect(events.onPressUp).toHaveBeenCalledTimes(1)
  })

  it.each(['Space', 'Enter'])('uses the current click action on %s release', async code => {
    const user = userEvent.setup()
    const archive = vi.fn()
    const row = (name: string, enabled = true) => {
      const onClick = enabled ? () => archive(name) : undefined
      return skin === 'default'
        ? <Button onClick={onClick}>归档{name}</Button>
        : <GlassButton onClick={onClick}>归档{name}</GlassButton>
    }
    const view = render(row('春'))
    await user.tab()
    await user.keyboard('[' + code + '>]')
    view.rerender(row('夏'))
    await user.keyboard('[/' + code + ']')
    expect(archive.mock.calls).toEqual([['夏']])

    await user.keyboard('[' + code + '>]')
    view.rerender(row('秋', false))
    await user.keyboard('[/' + code + ']')
    expect(screen.getByRole('button', { name: '归档秋' })).toHaveFocus()
    expect(archive).toHaveBeenCalledTimes(1)
  })

  it.each(['Space', 'Enter'])('defers a pending dialog trigger on %s until a new press', async code => {
    const change = vi.fn()
    const user = userEvent.setup()
    const Action = skin === 'default' ? Button : GlassButton
    const control = (busy: boolean) => <DialogTrigger isOpen={false} onOpenChange={change}>
      <Action isPending={busy}>打开影集</Action>
      <Popover><Dialog aria-label="影集">照片</Dialog></Popover>
    </DialogTrigger>
    const view = render(control(false))
    const trigger = screen.getByRole('button', { name: '打开影集' })
    await user.tab()
    await user.keyboard('[' + code + '>]')
    view.rerender(control(true))
    await user.keyboard('[/' + code + ']')
    expect(change).not.toHaveBeenCalled()
    expect(trigger).toHaveFocus()
    view.rerender(control(false))
    await user.keyboard('[' + code + ']')
    expect(change.mock.calls).toEqual([[true]])
  })

  it('picks up an action attached after keydown', async () => {
    const user = userEvent.setup()
    const click = vi.fn()
    const Action = skin === 'default' ? Button : GlassButton
    const view = render(<Action>归档</Action>)
    await user.tab()
    await user.keyboard('[Space>]')
    view.rerender(<Action onClick={click}>归档</Action>)
    await user.keyboard('[/Space]')
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('keeps the slot template and ref while suppressing pending slot actions', async () => {
    const user = userEvent.setup()
    const ref = createRef<HTMLButtonElement>()
    const slot = { ref, onClick: vi.fn(), onPress: vi.fn() }
    const Action = skin === 'default' ? Button.Root : GlassButton
    const item = (busy: boolean) => <ButtonContext value={{ ...slot,
      render: props => <button {...props} data-album="spring" /> }}>
      <Action isPending={busy}>归档</Action>
    </ButtonContext>
    const view = render(item(false))
    const button = screen.getByRole('button', { name: '归档' })
    await user.tab()
    await user.keyboard('[Space>]')
    view.rerender(item(true))
    expect(ref.current).toBe(button)
    expect(button).toHaveAttribute('data-album', 'spring')
    await user.keyboard('[/Space]')
    expect(slot.onClick).not.toHaveBeenCalled()
    expect(slot.onPress).not.toHaveBeenCalled()
    view.rerender(item(false))
    await user.keyboard('[Space]')
    expect(slot.onClick).toHaveBeenCalledTimes(1)
    expect(slot.onPress).toHaveBeenCalledTimes(1)
  })
})

describe.each(['default', 'glass', 'pending'])('%s switch during a disabled press', skin => {
  it('cannot replay the disabled pointer input after re-enabling', async () => {
    const change = vi.fn()
    const view = (blocked: boolean) => skin === 'default'
      ? <ToggleField label="同步" isSelected isDisabled={blocked} onChange={change} />
      : <GlassSwitch label="同步" checked disabled={skin === 'glass' && blocked}
        pending={skin === 'pending' && blocked} onCheckedChange={change} />
    const { rerender } = render(view(true))
    const input = screen.getByRole('switch')
    expect(input).toBeDisabled()
    const event = { button: 0, isPrimary: true, pointerType: 'mouse', pointerId: 1 }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      fireEvent.pointerDown(input, { ...event, buttons: 1 })
      fireEvent.pointerUp(input, { ...event, buttons: 0 })
      rerender(view(false))
      act(() => { vi.advanceTimersByTime(120) })
      expect(change).not.toHaveBeenCalled()
      expect(input).not.toHaveFocus()
    } finally {
      vi.useRealTimers()
    }
    input.focus()
    await userEvent.keyboard(' ')
    expect(change).toHaveBeenCalledExactlyOnceWith(false)
  })
})
