import { useContext, useLayoutEffect, useRef, type RefObject } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

type Origin = {
  folding: boolean
  label: DOMRect
  yearLeft?: number
  cell: DOMRect
  names: string[]
  cursor?: { rect: DOMRect; alpha: string }
  interrupted?: { edge: DOMRect; alpha: string; namesAlpha: string; clipPath: string; opacity: string }
}

const centerX = (r: DOMRect) => r.left + r.width / 2
const centerY = (r: DOMRect) => r.top + r.height / 2

const instant = () => window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches

// Keep the real month buttons above the inert days until the selection
// reaches its destination. A second choice can then take over mid-flight.
export function useMonthTravel(title: string, value: string | undefined, disabled: boolean, min?: string, max?: string) {
  const reduced = useContext(ThemeMotionContext)
  const pending = useRef<{ move: Animation; marker: HTMLElement } | null>(null)
  function cancel() {
    if (!pending.current) return
    const { move, marker } = pending.current
    pending.current = null
    move.onfinish = null
    move.cancel()
    marker.parentElement?.removeAttribute('data-moving')
    marker.remove()
  }
  useLayoutEffect(() => cancel, [title, value, reduced, disabled, min, max])

  function choose(button: HTMLButtonElement, open: () => void) {
    const grid = button.parentElement!
    const selected = grid.querySelector('button[aria-pressed=true]')
    if (!button.animate || reduced || instant() || (!pending.current && selected === button)) {
      cancel()
      open()
      return
    }
    const previous = pending.current?.marker ?? grid.parentElement?.querySelector('.eu-month-edge')
    const from = previous?.getBoundingClientRect() ?? selected?.querySelector('span')?.getBoundingClientRect()
    const alpha = previous ? getComputedStyle(previous).opacity : from ? '1' : '0'
    cancel()
    const marker = document.createElement('div')
    marker.className = 'eu-month-cursor'
    marker.setAttribute('aria-hidden', 'true')
    grid.setAttribute('data-moving', '')
    grid.append(marker)
    const box = grid.getBoundingClientRect()
    const to = button.getBoundingClientRect()
    const pad = button.clientLeft
    const width = to.width - 2 * pad
    const height = to.height - 2 * pad
    Object.assign(marker.style, {
      left: to.left - box.left + pad + 'px', top: to.top - box.top + pad + 'px',
      width: width + 'px', height: height + 'px',
    })
    const transform = from
      ? `translate(${centerX(from) - centerX(to)}px,${centerY(from) - centerY(to)}px) scale(${from.width / width},${from.height / height})`
      : 'none'
    const move = marker.animate([
      { transform, opacity: alpha }, { transform: 'none', opacity: '1' },
    ], { duration: previous ? 135 : 155, easing: 'cubic-bezier(.24,.65,.25,1)', fill: 'both' })
    pending.current = { move, marker }
    move.onfinish = () => {
      if (pending.current?.move !== move) return
      if (!button.isConnected || button.disabled || button.closest('[data-exiting]')) return cancel()
      // Keep the last frame painted until React commits the new grid.
      open()
    }
  }
  return { choose, cancel }
}

// The title and the year grid use the same two endpoints in either direction.
// Capture before React changes the title, including a partially travelled label.
export function useMonthReveal(header: RefObject<HTMLElement | null>, choosing: boolean, value: string | undefined) {
  const reduced = useContext(ThemeMotionContext)
  const origin = useRef<Origin | null>(null)
  useLayoutEffect(() => {
    const source = origin.current
    origin.current = null
    const bar = header.current
    const calendar = bar?.parentElement
    const grid = calendar?.querySelector<HTMLElement>('.eu-month-grid')
    if (!source || !grid?.animate || !calendar?.getAnimations || !bar || reduced || instant()) return
    const { folding, interrupted } = source
    const button = calendar.querySelector<HTMLElement>('.eu-month-options [aria-pressed=true]')
    const label = folding ? button?.querySelector('span') : bar.querySelector<HTMLElement>('[data-part=month]')
    if (!label) return

    // Cancel only the ordinary horizontal paging transition.
    for (const animation of calendar.getAnimations({ subtree: true })) {
      if ('animationName' in animation && animation.animationName === 'eu-date-arrive') animation.cancel()
    }
    const cell = button?.getBoundingClientRect() ?? source.cell
    const box = grid.getBoundingClientRect()
    const to = label.getBoundingClientRect()
    if (!box.width || !box.height) return
    const timing = { fill: 'backwards' as const, duration: interrupted ? 280 : 420, easing: 'cubic-bezier(.34,.02,.18,1)' }
    const x = centerX(source.label) - centerX(to)
    const y = centerY(source.label) - centerY(to)
    const shift = (node: HTMLElement, x: number, y: number) => node.animate([
      { transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' },
    ], timing)
    const moves = [shift(label, x, y)]
    if (folding) {
      for (const item of calendar.querySelectorAll<HTMLElement>('.eu-month-options button:not([aria-pressed=true]) span')) {
        moves.push(item.animate([{ opacity: interrupted?.namesAlpha ?? '0' }, { opacity: '1' }], {
          duration: 145, delay: interrupted ? 65 : 185, fill: 'backwards', easing: 'ease-out',
        }))
      }
    }
    const year = bar.querySelector<HTMLElement>('[data-part=year]')
    if (year && source.yearLeft != null) {
      const delta = source.yearLeft - year.getBoundingClientRect().left
      bar.querySelectorAll<HTMLElement>('[data-part]:not([data-part=month])').forEach(part => moves.push(shift(part, delta, 0)))
    }

    const edges = [cell.top - box.top, box.right - cell.right, box.bottom - cell.bottom, cell.left - box.left]
    const inset = edges.map(n => Math.max(0, n + 4) + 'px').join(' ')
    const small = { clipPath: `inset(${inset} round 10px)`, opacity: '0' }
    const large = { clipPath: 'inset(-2px round 0px)', opacity: '1' }
    const start = interrupted ? { clipPath: interrupted.clipPath, opacity: interrupted.opacity } : folding ? large : small
    moves.push(grid.animate([start, folding ? small : large], {
      ...timing, duration: timing.duration - 60, delay: folding || interrupted ? 0 : 60, fill: 'both',
    }))

    // Only text is duplicated during departure. The real day grid stays inert
    // while the month options are active, even during an interrupted fold.
    const layer = document.createElement('div')
    layer.className = 'eu-month-departure'
    layer.setAttribute('aria-hidden', 'true')
    for (const name of source.names) {
      const part = document.createElement('span')
      part.textContent = name
      layer.append(part)
      if (interrupted) part.style.opacity = interrupted.namesAlpha
    }
    const edge = document.createElement('div')
    edge.className = 'eu-month-edge'
    layer.append(edge)
    layer.style.top = bar.offsetHeight + 'px'
    calendar.append(layer)
    if (folding) calendar.dataset.folding = ''
    const surface = (rect: DOMRect, pad: number, opacity: string) => ({
      transform: `translate(${centerX(rect) - centerX(box)}px,${centerY(rect) - centerY(box)}px) scale(${(rect.width - pad) / box.width},${(rect.height - pad) / box.height})`,
      borderRadius: pad ? '32px / 47px' : '12px', opacity,
    })
    const tile = surface(cell, 8, '1')
    const full = surface(box, 0, '0')
    const initial = source.cursor ? surface(source.cursor.rect, 0, source.cursor.alpha)
      : interrupted ? surface(interrupted.edge, 0, interrupted.alpha) : folding ? full : tile
    const expand = edge.animate([initial, folding ? tile : full], { ...timing, fill: 'forwards' })
    const clear = () => {
      delete calendar.dataset.folding
      layer.remove()
      for (const move of moves) move.cancel()
    }
    expand.onfinish = clear
    return () => {
      expand.onfinish = null
      expand.cancel()
      clear()
    }
  }, [header, reduced, choosing, value])

  return (button?: HTMLButtonElement) => {
    const bar = header.current
    const calendar = bar?.parentElement
    const grid = calendar?.querySelector<HTMLElement>('.eu-month-grid')
    const label = button ? button.querySelector('span') : bar?.querySelector('[data-part=month]')
    if (!bar || !calendar || !grid || !label || reduced) return
    const edge = calendar.querySelector('.eu-month-edge')
    const cursor = calendar.querySelector('.eu-month-cursor')
    const sibling = button ? calendar.querySelector('.eu-month-options button:not([aria-pressed=true]) span')
      : calendar.querySelector('.eu-month-departure span')
    origin.current = {
      folding: !button,
      cursor: cursor ? { rect: cursor.getBoundingClientRect(), alpha: getComputedStyle(cursor).opacity } : undefined,
      label: label.getBoundingClientRect(),
      yearLeft: bar.querySelector('[data-part=year]')?.getBoundingClientRect().left,
      cell: (button ?? grid).getBoundingClientRect(),
      names: button ? Array.from(button.parentElement!.querySelectorAll('button'), item => item === button ? '' : item.textContent ?? '') : [],
      interrupted: edge ? {
        namesAlpha: sibling ? getComputedStyle(sibling).opacity : '0',
        edge: edge.getBoundingClientRect(), alpha: getComputedStyle(edge).opacity,
        clipPath: getComputedStyle(grid).clipPath, opacity: getComputedStyle(grid).opacity,
      } : undefined,
    }
  }
}
