import { expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ScrollArea } from '../src/index.js'
import { GlassScrollArea } from '../src/glass/index.js'

it.each([ScrollArea, GlassScrollArea])('tracks travel only on the current custom viewport', Area => {
  const renderArea = (section: boolean) => <Area label="相册" viewport={section ? <section /> : <div />}>
    相册内容
  </Area>
  const { rerender } = render(renderArea(false))
  const scrollport = () => {
    const port = screen.getByRole('region', { name: '相册' })
    Object.defineProperties(port, {
      clientHeight: { value: 100 }, scrollHeight: { value: 500 },
      clientWidth: { value: 120 }, scrollWidth: { value: 420 },
    })
    return port
  }
  const original = scrollport()
  const frame = original.parentElement!
  const scroll = (node: HTMLElement, by: number) => {
    node.scrollTop = node.scrollLeft = by
    fireEvent.scroll(node)
  }
  scroll(original, 155)
  expect(frame).toHaveAttribute('data-eu-travel-y')
  expect(frame).toHaveAttribute('data-eu-travel-x')
  rerender(renderArea(true))
  const replacement = scrollport()
  expect(replacement).not.toBe(original)
  expect(replacement.parentElement).toBe(frame)
  scroll(original, 320)
  expect(frame).not.toHaveAttribute('data-eu-travel-y')
  expect(frame).not.toHaveAttribute('data-eu-travel-x')
  const rail = frame.querySelector('.eu-scrollbar[data-orientation="vertical"]')!
  fireEvent.wheel(rail, { deltaY: 40 })
  expect(replacement.scrollTop).toBe(40)
  expect(original.scrollTop).toBe(320)
  scroll(replacement, 180)
  expect(frame).toHaveAttribute('data-eu-travel-y')
  expect(frame).toHaveAttribute('data-eu-travel-x')
  rerender(renderArea(true))
  expect(frame).toHaveAttribute('data-eu-travel-y')
})
