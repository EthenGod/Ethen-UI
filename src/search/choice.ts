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

/** Keep an explicit choice on the same result as a caller refreshes the list. */
export function useSearchChoice(items: readonly SearchItem[], viewport: RefObject<HTMLDivElement | null>,
  open: boolean, query: string, autoFirst = false) {
  // undefined follows the initial policy. null means a choice was removed:
  // Enter must not confirm a neighbour or revive a result that reappears.
  const [choice, select] = useState<string | null>()
  const pointed = useRef(-1)
  const point = useCallback((id: string, index: number) => { pointed.current = index; select(id) }, [])
  const active = choice === undefined && autoFirst && items.length ? 0 :
    choice == null ? -1 : items.findIndex(item => item.id === choice)

  useLayoutEffect(() => {
    if (open && viewport.current) viewport.current.scrollTop = 0
  }, [open, query, viewport])

  useLayoutEffect(() => {
    const hover = pointed.current
    pointed.current = -1
    if (choice != null && active < 0) select(null)
    // Hovering a partly visible option must not move it under the pointer.
    const view = viewport.current
    if (!open || !view || choice == null || active === hover || active < 0) return
    const list = view.querySelector<HTMLElement>('[role="listbox"]')
    const option = list?.children[active]
    if (!list || !option) return
    const row = option.getBoundingClientRect(), area = view.getBoundingClientRect()
    const edge = row.top < area.top || row.height > area.height ? row.top :
      row.bottom > area.bottom ? row.bottom - area.height : null
    if (edge === null) return
    // Use the full list for the scale. Rounding a short viewport to whole
    // pixels would multiply the error when jumping hundreds of rows.
    const content = list.getBoundingClientRect()
    if (content.height) view.scrollTop = (edge - content.top) * list.offsetHeight / content.height
  }, [active, choice, open, query, viewport])

  return { active, select, point }
}
