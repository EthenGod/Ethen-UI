import { createRef, useLayoutEffect } from 'react'
import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { mergeRefs, useEvent, useIsSSR } from '../src/lib/react-tools.js'
import { cn } from '../src/lib/cn.js'

it('uses the server snapshot during hydration then resumes a normal client render', () => {
  const snapshots: boolean[] = []
  function Content() {
    const pending = useIsSSR()
    snapshots.push(pending)
    return <span>{pending ? 'server' : 'client'}</span>
  }
  const container = document.body.appendChild(document.createElement('div'))
  container.innerHTML = renderToString(<Content/>)
  const node = container.firstChild
  expect(node?.textContent).toBe('server')
  const view = render(<Content/>, { container, hydrate: true })
  expect(container.firstChild).toBe(node)
  expect(node?.textContent).toBe('client')
  expect(snapshots.slice(0, 2)).toEqual([true, true])
  expect(snapshots.at(-1)).toBe(false)
  view.unmount()
})

it('keeps one event identity and resolves the latest handler before layout effects', () => {
  const responses: (string | undefined)[] = []
  const callbacks = new Set()
  function Probe({ handler }: { handler?: (id: number) => string }) {
    const invoke = useEvent(handler)
    useLayoutEffect(() => {
      callbacks.add(invoke)
      responses.push(invoke(3))
    })
    return null
  }
  const view = render(<Probe handler={id => 'old-' + id}/>)
  view.rerender(<Probe handler={id => 'new-' + id}/>)
  view.rerender(<Probe/>)
  expect(callbacks.size).toBe(1)
  expect(responses).toEqual(['old-3', 'new-3', undefined])
})

it('preserves null detachment and per-attachment cleanup across nested refs', () => {
  const obj = createRef<HTMLDivElement>()
  const receive = vi.fn()
  const inner = mergeRefs<HTMLDivElement>(obj, receive)
  const node = document.createElement('div')
  expect(inner(node)).toBeUndefined()
  inner(null)
  expect(receive.mock.calls).toEqual([[node], [null]])
  const cleanup = vi.fn()
  const attach = vi.fn(() => cleanup)
  const view = render(<div ref={mergeRefs<HTMLDivElement>(inner, undefined, attach)}/>)
  expect(obj.current).toBe(view.container.firstChild)
  view.unmount()
  expect(obj.current).toBeNull()
  expect(receive).toHaveBeenLastCalledWith(null)
  expect(attach).toHaveBeenCalledTimes(1)
  expect(cleanup).toHaveBeenCalledTimes(1)
})

it('retains conditional token order and the existing Tailwind conflict policy', () => {
  const attrs = { 'py-2': true, 'border-0': false, 'w-10': true }
  expect(cn('eu-field p-1', false, [null, attrs, ['w-12']], 'p-4')).toBe('eu-field w-12 p-4')
  expect(cn('eu-shell', 0, 2, '', undefined, true, () => 'ignored')).toBe('eu-shell 2')
  expect(cn('mx-1 hover:text-red-400', 'mx-3 hover:text-blue-500')).toBe('mx-3 hover:text-blue-500')
  expect(cn('  eu-field  ', ['\tpx-2', null, 'px-4\n'])).toBe('eu-field px-4')
  expect(cn('eu-theme', 'dark', 'eu-theme')).toBe('eu-theme dark eu-theme')
  expect(cn('eu-button', 'focus:[&>span]:w-4', 'focus:[&>span]:w-[18px]')).toBe('eu-button focus:[&>span]:w-[18px]')
})

it('cleans up each old attachment before reusing a composed ref for a replacement', () => {
  const events: string[] = []
  const host = createRef<HTMLDivElement>()
  const track = (name: string) => (node: HTMLDivElement | null) => {
    if (!node) throw Error('An explicit cleanup must replace the null callback')
    events.push('+' + name + node.id)
    return () => { events.push('-' + name + node.id) }
  }
  const ref = mergeRefs(track('a'), host, undefined, track('b'))
  const view = render(<div ref={ref} id="1" key="1"/>)
  view.rerender(<div ref={ref} id="2" key="2"/>)
  expect(host.current?.id).toBe('2')
  view.unmount()
  expect(host.current).toBeNull()
  expect(events).toEqual(['+a1', '+b1', '-a1', '-b1', '+a2', '+b2', '-a2', '-b2'])
})
