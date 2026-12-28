import { createRef, useContext } from 'react'
import { render } from '@testing-library/react'
import { renderToStaticMarkup as html } from 'react-dom/server'
import { expect, it } from 'vitest'
import * as upstreamIcons from 'lucide-react'
import { LucideProvider } from 'lucide-react'
import { MotionConfig as Config, MotionConfigContext, PresenceContext, motion } from 'motion/react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { twMerge as merge } from 'tailwind-merge'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../src/layout/index.js'
import * as icons from '../src/vendor/icons/index.js'
import { AnimatePresence, MotionConfig, motion as localMotion, useIsPresent, useSpring, useTransform } from '../src/vendor/motion/index.js'
import * as gallery from '../src/vendor/panels/index.js'
import { twMerge } from '../src/vendor/classes/index.js'

it('matches every selected SVG including aliases, accessible names and host provider settings', () => {
  for (const name of Object.keys(icons) as (keyof typeof icons)[]) {
    const Icon = icons[name]
    const Original = upstreamIcons[name]
    const render = (Glyph: typeof Icon) => html(
      <LucideProvider color="#456abc" size={31} strokeWidth={1.75} absoluteStrokeWidth className="host">
        <Glyph/><Glyph aria-label={name} className="custom" size={16}/>
      </LucideProvider>,
    )
    expect(render(Icon), name).toBe(render(Original))
  }
})

it('keeps a live SVG and its ref in sync with provider changes across renders', () => {
  const ref = createRef<SVGSVGElement>()
  const pair = (size: number, color: string, absolute: boolean) => (
    <LucideProvider size={size} color={color} strokeWidth={1.5} absoluteStrokeWidth={absolute}>
      <icons.Heart ref={ref} aria-label="收藏" />
      <upstreamIcons.Heart aria-label="收藏" />
    </LucideProvider>
  )
  const view = render(pair(16, 'red', false))
  const first = ref.current
  expect(first).toBe(view.container.firstChild)
  expect(first?.outerHTML).toBe(view.container.lastElementChild?.outerHTML)
  view.rerender(pair(36, 'teal', true))
  expect(ref.current).toBe(first)
  expect(first?.getAttribute('width')).toBe('36')
  expect(first?.getAttribute('stroke')).toBe('teal')
  expect(first?.outerHTML).toBe(view.container.lastElementChild?.outerHTML)
  view.unmount()
  expect(ref.current).toBeNull()
})

it('shares the host motion renderer, inherited options and presence even in a local transition', () => {
  expect(localMotion).toBe(motion)
  function Probe() {
    const parent = useContext(MotionConfigContext)
    const presence = useContext(PresenceContext)
    const source = useSpring(21)
    const value = useTransform(source, n => n * 2)
    return <span>{[parent.isStatic, parent.reducedMotion, !!presence, useIsPresent(), value.get()].join('/')}</span>
  }
  expect(html(
    <Config isStatic reducedMotion="always">
      <MotionConfig><AnimatePresence><Probe key="shared"/></AnimatePresence></MotionConfig>
    </Config>,
  )).toBe('<span>true/always/true/true/42</span>')
})

it('keeps mixed host panel trees working in either direction and reproduces the gallery markup', () => {
  expect(html(<Group><ResizablePanel/><ResizableHandle/><ResizablePanel/></Group>)).toContain('调整面板大小')
  expect(html(<ResizablePanelGroup><Panel/><Separator/><Panel/></ResizablePanelGroup>)).toContain('resizable-panel-group')
  expect(html(<gallery.Group><gallery.Panel/><gallery.Separator/><gallery.Panel/></gallery.Group>))
    .toBe(html(<Group><Panel/><Separator/><Panel/></Group>))
})

it('matches the pinned class conflict rules in both argument orders', () => {
  const tokens = ['eu-field', 'px-2', 'pl-4', 'p-3', '!px-2', 'text-sm/6', 'leading-8', 'w-8', 'w-[var(--w)]',
    'hover:text-gray-400', 'hover:text-red-500', 'dark:focus:p-4', 'focus:dark:p-1', '[&>*]:flex', '[&>*]:grid']
  for (const a of tokens) for (const b of tokens) expect(twMerge(a, b)).toBe(merge(a, b))
})
