import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button, ButtonGroup } from '../src/index.js'
import { GlassButton } from '../src/glass/index.js'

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
})
