import { render, screen } from '@testing-library/react'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { Theme, useTheme } from '../src/theme.js'

function PortaledContent() {
  const context = useTheme()
  if (!context.portalContainer) return null
  return createPortal(<span data-testid="portaled">{context.resolvedMode}</span>, context.portalContainer)
}

describe('theme isolation', () => {
  it('defaults to dark when the system is light', () => {
    const { container } = render(<Theme><PortaledContent /></Theme>)
    expect(container.firstElementChild).toHaveAttribute('data-eu-mode', 'dark')
    expect(screen.getByTestId('portaled')).toHaveTextContent('dark')
  })

  it('keeps nested themes and their portaled content in the correct scope', () => {
    const { container } = render(<Theme mode="light" accent="teal"><Theme mode="dark" accent="rose"><PortaledContent /></Theme></Theme>)
    const portaled = screen.getByTestId('portaled')
    expect(portaled.closest('[data-eu-mode]')).toHaveAttribute('data-eu-mode', 'dark')
    expect(portaled.closest('[data-eu-accent]')).toHaveAttribute('data-eu-accent', 'rose')
    expect(container.firstElementChild).toHaveAttribute('data-eu-mode', 'light')
  })
  it('changes theme without remounting editable content', () => {
    const { rerender } = render(<Theme mode="light"><input aria-label="草稿" defaultValue="保留内容" /></Theme>)
    const field = screen.getByLabelText('草稿')
    rerender(<Theme mode="dark" density="compact"><input aria-label="草稿" defaultValue="保留内容" /></Theme>)
    expect(screen.getByLabelText('草稿')).toBe(field)
    expect(field).toHaveValue('保留内容')
  })
  it('allows app-level reduced motion independent of the OS preference', () => {
    const { container } = render(<Theme motion="reduced" />)
    expect(container.firstElementChild).toHaveAttribute('data-reduce-motion', 'true')
  })
  it('completes only active component transitions whose duration was reduced to zero', () => {
    const demo = (motion: 'system' | 'reduced') => <Theme motion={motion}>
      <span className="popover" style={{ transitionDuration: '0s' }} />
      <span data-slot="custom" style={{ transitionDuration: '4s' }} />
      <span style={{ transitionDuration: '0s' }} />
    </Theme>
    const { container, rerender } = render(demo('system'))
    const root = container.firstElementChild!
    const [panel, custom, host] = Array.from(root.querySelectorAll('span'))
    const running = { effect: { target: panel }, playState: 'running', playbackRate: 1 }
    const transition = { ...running, transitionProperty: 'opacity' }
    const complete = vi.fn()
    const leaveAlone = vi.fn()
    Object.defineProperty(root, 'getAnimations', { value: () => [
      { ...transition, finish: complete },
      { ...transition, playbackRate: 0, finish: leaveAlone },
      { ...transition, playState: 'paused', finish: leaveAlone },
      { ...transition, effect: { target: custom }, finish: leaveAlone },
      { ...transition, effect: { target: host }, finish: leaveAlone },
      { ...running, finish: leaveAlone },
    ] })
    rerender(demo('system'))
    expect(complete).not.toHaveBeenCalled()
    rerender(demo('reduced'))
    expect(complete).toHaveBeenCalledTimes(1)
    expect(leaveAlone).not.toHaveBeenCalled()
  })
})
