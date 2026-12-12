'use client'

import { cloneElement, useCallback, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react'
import type { SearchItem } from './types.js'

/** Reuse the unselected elements when just the current choice moves. */
export function withSelection(rows: ReactElement<{ selected: boolean }>[], active: number) {
  if (!rows[active]) return rows
  const options = rows.slice()
  options[active] = cloneElement(rows[active], { selected: true })
  return options
}

function revealChoice(view: HTMLElement, option: Element) {
  const list = option.parentElement
  if (!list) return
  const row = option.getBoundingClientRect(), area = view.getBoundingClientRect()
  const start = row.top < area.top || row.height > area.height
  if (!start && row.bottom <= area.bottom) return
  // Keep the fractional height of the full list. Rounding the scale before
  // a long jump can crop the choice by several pixels at non-integer zoom.
  const content = list.getBoundingClientRect()
  if (!content.height) return
  const height = parseFloat(getComputedStyle(list).height) || list.offsetHeight
  const edge = start ? row.top : row.bottom - area.height
  const target = (edge - content.top) * height / content.height
  // Some engines truncate scroll offsets. Round towards the visible side.
  view.scrollTop = start ? Math.floor(target) : Math.ceil(target)
}

/** Keep an explicit choice on the same result as a caller refreshes the list. */
export function useSearchChoice(items: readonly SearchItem[], viewport: RefObject<HTMLDivElement | null>,
  open: boolean, query: string, autoFirst = false) {
  // undefined follows the initial policy. null means a choice was removed:
  // Enter must not confirm a neighbour or revive a result that reappears.
  const [choice, setChoice] = useState<string | null>()
  // null leaves scrolling to the user. A hovered index stays still under the
  // pointer until a refresh moves that result. Arrows follow immediately.
  const anchor = useRef<'choice' | number | null>(null)
  const tracked = useRef<Element | null>(null)
  const select = useCallback((id: string | null | undefined, hoveredIndex?: number) => {
    anchor.current = hoveredIndex ?? null
    setChoice(id)
  }, [])
  const active = choice === undefined && autoFirst && items.length ? 0 :
    choice == null ? -1 : items.findIndex(item => item.id === choice)

  function follow() {
    anchor.current = 'choice'
    const view = viewport.current
    const option = view?.querySelector('[role="listbox"]')?.children[active]
    tracked.current = option ?? null
    if (view && option) revealChoice(view, option)
  }
  function move(index: number) {
    anchor.current = 'choice'
    // At a list boundary an arrow can bring the same row back after a wheel
    // gesture. Setting the same choice would not trigger another render.
    if (index === active) follow()
    setChoice(items[index].id)
  }

  useLayoutEffect(() => {
    const view = viewport.current, frame = view?.parentElement
    const Observer = view?.ownerDocument.defaultView?.ResizeObserver
    if (!open || !view || !frame || !Observer) return
    // The outer width stays fixed as the scrollbar enters and exits. Use its
    // layout width so transforms and fractional zoom keep the same line breaks.
    const list = view.querySelector('[role="listbox"]')
    let width = 0, height = 0
    const observer = new Observer(entries => {
      let reflow = false
      for (const entry of entries) {
        if (entry.target === frame) {
          const next = entry.borderBoxSize?.[0]?.inlineSize
          if (next && next !== width) {
            width = next
            view.style.setProperty('--eu-choice-width', width + 'px')
            view.setAttribute('data-eu-choice-sized', '')
          }
          reflow = true
        } else if (entry.contentRect.height !== height) {
          // New titles or a different font can wrap without changing the frame.
          // Ignore width-only changes while the scrollbar slides in and out.
          height = entry.contentRect.height
          reflow = true
        }
      }
      if (reflow && anchor.current === 'choice' && tracked.current) revealChoice(view, tracked.current)
    })
    // Window changes can wrap earlier rows or reduce the available height.
    // Follow the keyboard choice until the user takes over scrolling.
    const release = () => { anchor.current = null }
    frame.addEventListener('wheel', release, { passive: true })
    frame.addEventListener('pointerdown', release, true)
    observer.observe(frame, { box: 'border-box' })
    if (list) observer.observe(list)
    return () => {
      observer.disconnect()
      frame.removeEventListener('wheel', release)
      frame.removeEventListener('pointerdown', release, true)
      view.style.removeProperty('--eu-choice-width')
      view.removeAttribute('data-eu-choice-sized')
    }
  }, [open, viewport])

  useLayoutEffect(() => {
    if (open && viewport.current) viewport.current.scrollTop = 0
  }, [open, query, viewport])

  useLayoutEffect(() => {
    tracked.current = null
    if (choice != null && active < 0) select(null)
    // A parent render can change line breaks above the choice even with
    // the same array, same selected index and same overall list height.
    if (open && active >= 0 && anchor.current != null && anchor.current !== active) follow()
  })

  return { active, select, move }
}
