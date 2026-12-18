import { useContext, useLayoutEffect, useRef, type RefObject } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Cache the selected day in calendar coordinates before another month
// replaces its week rows. Use fractions so a scaling popover has no effect.
function dayTile(node: HTMLSpanElement, calendar: HTMLElement) {
  const day = node.parentElement!
  const cell = day.getBoundingClientRect()
  const box = calendar.getBoundingClientRect()
  if (!box.width || !box.height) return
  return {
    text: node.textContent, today: day.hasAttribute('data-today'),
    left: (cell.left - box.left) / box.width * 100 + '%', top: (cell.top - box.top) / box.height * 100 + '%',
    width: cell.width / box.width * 100 + '%', height: cell.height / box.height * 100 + '%',
  }
}

// Slide only the selection surface. The date text and today's dot stay put.
// The popup can finish the same motion during its non-interactive exit.
export function useDayMotion(header: RefObject<HTMLElement | null>, value: string | undefined, title: string) {
  const reduced = useContext(ThemeMotionContext)
  const last = useRef<{ node: HTMLSpanElement; month: string; tile: ReturnType<typeof dayTile> } | null>(null)
  useLayoutEffect(() => {
    const calendar = header.current?.parentElement
    const prior = last.current
    const next = calendar?.querySelector<HTMLSpanElement>('.eu-day[data-selected]:not([data-outside-month]) > span')
    last.current = calendar && next && !next.closest('[inert]') && !reduced ? {
      node: next, month: title, tile: dayTile(next, calendar),
    } : null
    if (!calendar || !prior || reduced || calendar.querySelector('.eu-month-options') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return
    // Only move between dates within the same month. The previous calendar
    // row may have been reused at a different height by the next month.
    if (prior.month !== title) {
      if (next || !prior.tile) return
      const { text, today, ...position } = prior.tile
      const tile = document.createElement('div')
      tile.className = 'eu-day'
      tile.dataset.departing = ''
      tile.toggleAttribute('data-today', today)
      tile.setAttribute('aria-hidden', 'true')
      Object.assign(tile.style, position)
      const label = document.createElement('span')
      label.textContent = text
      tile.append(label)
      calendar.append(tile)
      // Only delay digits directly behind the retiring tile. In a six-week
      // month its old center can straddle two new rows.
      const rect = tile.getBoundingClientRect()
      const covered = Array.from(calendar.querySelectorAll<HTMLElement>('.eu-month-grid .eu-day > span'))
        .filter(span => {
          const cell = span.parentElement!.getBoundingClientRect()
          const x = cell.left + cell.width / 2
          const y = cell.top + cell.height / 2
          return x >= rect.left && x <= rect.right && y >= rect.top - 6 && y <= rect.bottom + 6
        })
      for (const span of covered) {
        span.animate([{ opacity: 0 }, { offset: .48, opacity: 0 }, { opacity: 1 }], { duration: 165 })
      }
      const remove = () => tile.remove()
      tile.addEventListener('animationend', remove, { once: true })
      tile.addEventListener('animationcancel', remove, { once: true })
      return remove
    }
    if (!next || prior.node === next || !prior.node.isConnected) return
    const from = prior.node.getBoundingClientRect()
    const to = next.getBoundingClientRect()
    next.style.setProperty('--eu-day-x', from.left - to.left + 'px')
    next.style.setProperty('--eu-day-y', from.top - to.top + 'px')
    next.dataset.daySlide = ''
    // An inline calendar stays mounted. Restore ordinary hover transitions
    // after the slide, but keep a closing popup's exit animation intact.
    const finish = (event: AnimationEvent) => {
      if (event.animationName === 'eu-day-slide' && !next.closest('[data-exiting]')) delete next.dataset.daySlide
    }
    next.addEventListener('animationend', finish)
    return () => {
      next.removeEventListener('animationend', finish)
      delete next.dataset.daySlide
      next.style.removeProperty('--eu-day-x')
      next.style.removeProperty('--eu-day-y')
    }
  }, [header, value, title, reduced])
}
