import { useId, useLayoutEffect, useRef } from 'react'

export function useMonthGrid(choosing: boolean, selected: number, disabled: boolean) {
  const choices = useRef<HTMLDivElement>(null)
  const enter = useRef(false)
  const previous = useRef<{ button: HTMLButtonElement, index: number } | null>(null)

  // Deliberately refresh the ref each commit. Its cleanup runs before a
  // focused arrow is disabled or a leap month disappears from the grid.
  function watch(button: HTMLButtonElement | null) {
    if (!button) return
    return () => {
      if (!button.matches(':focus')) return
      const index = Array.from(choices.current?.querySelectorAll('button') ?? []).indexOf(button)
      previous.current = { button, index }
    }
  }

  const yearId = useId()
  useLayoutEffect(() => {
    const calendar = choices.current?.parentElement
    if (!calendar) return
    // React Aria puts the day heading and a screen-reader next-page
    // button outside CalendarGrid. In month mode neither belongs to the
    // active level. Keep both mounted for the trip back to the day view.
    const previous = calendar.getAttribute('aria-labelledby')
    calendar.setAttribute('aria-labelledby', yearId)
    const dayTools = calendar.querySelectorAll<HTMLElement>(
      ':scope > div:not(.eu-month-options,.eu-day-view) > :is(h2, button[tabindex="-1"]):not([hidden])',
    )
    for (const el of dayTools) el.hidden = true
    return () => {
      if (previous === null) calendar.removeAttribute('aria-labelledby')
      else calendar.setAttribute('aria-labelledby', previous)
      for (const el of dayTools) el.hidden = false
    }
  }, [choosing, yearId])

  useLayoutEffect(() => {
    const grid = choices.current
    const prior = previous.current
    previous.current = null
    const entering = enter.current
    enter.current = false
    if (!grid || disabled) return
    if (!entering) {
      if (!prior || (prior.button.isConnected && !prior.button.disabled)) return
      const active = (grid.getRootNode() as Document | ShadowRoot).activeElement
      if (active && active !== prior.button && active !== grid.ownerDocument.body) return
    }
    const buttons = Array.from(grid.querySelectorAll('button'))
    const index = prior && prior.index >= 0 ? prior.index : selected
    const enabled = (button: HTMLButtonElement) => !button.disabled
    const target = buttons.slice(Math.max(0, index)).find(enabled) ?? buttons.reverse().find(enabled)
    target?.focus({ preventScroll: true })
  })
  return { choices, yearId, watch, enter }
}
