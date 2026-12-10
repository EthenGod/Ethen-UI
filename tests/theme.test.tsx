import { render, screen } from '@testing-library/react'
import { createPortal } from 'react-dom'
import { describe, expect, it } from 'vitest'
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
})
