import { useContext, useLayoutEffect, useRef, type RefObject } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Only a committed month choice carries geometry across the two grids.
// Escape, paging in the day grid and ordinary rerenders have no such origin.
export function useMonthReveal(header: RefObject<HTMLElement | null>, title: string, value: string | undefined) {
  const reduced = useContext(ThemeMotionContext)
  const origin = useRef<{ cell: DOMRect; yearLeft?: number; names: string[] } | null>(null)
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
    // Let the selected tile read as the origin before accelerating. A
    // transform on an empty surface avoids relayout on each expansion frame.
    const timing = { duration: 420, easing: 'cubic-bezier(.34,.02,.18,1)' }
    const moves = [
      label.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], timing),
      grid.animate([
        { clipPath: `inset(${inset} round 10px)`, opacity: 0 },
        { clipPath: 'inset(-2px round 0px)', opacity: 1 },
      ], { ...timing, duration: 360, delay: 74, fill: 'backwards' }),
    ]
    const year = bar.querySelector<HTMLElement>('[data-part=year]')
    if (year && source.yearLeft != null) {
      const delta = source.yearLeft - year.getBoundingClientRect().left
      for (const part of Array.from(bar.querySelectorAll<HTMLElement>('[data-part]:not([data-part=month])'))) {
        moves.push(part.animate([{ transform: `translateX(${delta}px)` }, { transform: 'translateX(0)' }], timing))
      }
    }
    // Preserve just the outgoing labels, never duplicate interactive cells.
    const layer = document.createElement('div')
    layer.className = 'eu-month-departure'
    layer.setAttribute('aria-hidden', 'true')
    for (const name of source.names) {
      const part = document.createElement('span')
      part.textContent = name
      layer.append(part)
    }
    const edge = document.createElement('div')
    edge.className = 'eu-month-edge'
    layer.append(edge)
    bar.parentElement.append(layer)
    layer.style.top = bar.offsetHeight + 'px'
    const dx = from.left + from.width / 2 - box.left - box.width / 2
    const dy = from.top + from.height / 2 - box.top - box.height / 2
    const originTransform = `translate(${dx}px,${dy}px) scale(${(from.width - 8) / box.width},${(from.height - 8) / box.height})`
    const expand = edge.animate([
      { transform: originTransform, borderRadius: '32px / 47px', opacity: 1 },
      { transform: 'none', borderRadius: '12px', opacity: 0 },
    ], timing)
    expand.onfinish = () => layer.remove()
    return () => {
      for (const move of moves) move.cancel()
      expand.cancel()
      layer.remove()
    }
  }, [header, reduced, title, value])
  return (button: HTMLButtonElement) => {
    origin.current = {
      cell: button.getBoundingClientRect(),
      names: Array.from(button.parentElement!.children, item => item === button ? '' : item.textContent ?? ''),
      yearLeft: header.current?.querySelector('[data-part=year]')?.getBoundingClientRect().left,
    }
  }
}
