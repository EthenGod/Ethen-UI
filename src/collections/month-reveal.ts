import { useContext, useLayoutEffect, useRef, type RefObject } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Only a committed month choice carries geometry across the two grids.
// Escape, paging in the day grid and ordinary rerenders have no such origin.
export function useMonthReveal(header: RefObject<HTMLElement | null>, title: string) {
  const reduced = useContext(ThemeMotionContext)
  const origin = useRef<{ cell: DOMRect; yearLeft?: number } | null>(null)
  useLayoutEffect(() => {
    const source = origin.current
    origin.current = null
    const bar = header.current
    const grid = bar?.parentElement?.querySelector<HTMLElement>('.eu-month-grid')
    const label = bar?.querySelector<HTMLElement>('[data-part=month]')
    if (!source || !grid?.animate || !bar?.parentElement?.getAnimations || !label || reduced ||
      window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return

    // Replace the usual next/previous month slide. Leave independent focus
    // feedback and the glass surface physics alone.
    for (const animation of bar.parentElement.getAnimations({ subtree: true })) {
      if ('animationName' in animation && animation.animationName === 'eu-date-arrive') animation.cancel()
    }
    const from = source.cell
    const box = grid.getBoundingClientRect()
    const to = label.getBoundingClientRect()
    const x = from.left + from.width / 2 - to.left - to.width / 2
    const y = from.top + from.height / 2 - to.top - to.height / 2
    const edges = [from.top - box.top, box.right - from.right, box.bottom - from.bottom, from.left - box.left]
    const inset = edges.map(value => Math.max(0, value + 4) + 'px').join(' ')
    const timing = { duration: 290, easing: 'cubic-bezier(.22,.72,.22,1)' }
    const moves = [
      label.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], timing),
      grid.animate([
        { clipPath: `inset(${inset} round 10px)`, opacity: .05 },
        { clipPath: 'inset(-2px round 0px)', opacity: 1 },
      ], { ...timing, delay: 36, fill: 'backwards' }),
    ]
    const year = bar.querySelector<HTMLElement>('[data-part=year]')
    if (year && source.yearLeft != null) {
      const delta = source.yearLeft - year.getBoundingClientRect().left
      for (const part of Array.from(bar.querySelectorAll<HTMLElement>('[data-part]:not([data-part=month])'))) {
        moves.push(part.animate([{ transform: `translateX(${delta}px)` }, { transform: 'translateX(0)' }], timing))
      }
    }
    // A separate edge can expand without stretching the day numbers.
    const edge = document.createElement('div')
    edge.className = 'eu-month-edge'
    edge.setAttribute('aria-hidden', 'true')
    bar.parentElement.append(edge)
    const expand = edge.animate([
      { opacity: 1, inset: `${from.top - box.top + bar.offsetHeight + 4}px ${edges[1] + 4}px ${edges[2] + 4}px ${edges[3] + 4}px` },
      { inset: bar.offsetHeight + 'px 0 0 0', opacity: 0 },
    ], timing)
    expand.onfinish = () => edge.remove()
    return () => {
      for (const move of moves) move.cancel()
      expand.cancel()
      edge.remove()
    }
  }, [header, reduced, title])
  return (button: HTMLButtonElement) => {
    origin.current = {
      cell: button.getBoundingClientRect(),
      yearLeft: header.current?.querySelector('[data-part=year]')?.getBoundingClientRect().left,
    }
  }
}
