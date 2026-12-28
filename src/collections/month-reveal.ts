import { useLayoutEffect, useRef, type RefObject } from 'react'
import { localPixels } from './date-space.js'

type Origin = {
  folding: boolean
  label: DOMRect
  cell: DOMRect
  inset: number
  names?: HTMLDivElement
  cursor?: { rect: DOMRect; alpha: string }
  interrupted?: { edge: DOMRect; alpha: string; namesAlpha: string; clipPath: string; opacity: string }
}

// The outgoing labels share one fade. Keep their individual typography
// and disabled opacity, and start an interrupted year slide where it was.
function departingNames(button: HTMLButtonElement, offset?: string) {
  const names = button.ownerDocument.createElement('div')
  names.className = 'eu-month-names'
  if (offset) names.style.translate = offset
  for (const item of button.parentElement!.querySelectorAll('button')) {
    const part = button.ownerDocument.createElement('span')
    if (item !== button) part.textContent = item.textContent
    if (item.disabled) part.dataset.disabled = ''
    if (item.getAttribute('aria-pressed') === 'true') part.dataset.selected = ''
    names.append(part)
  }
  return names
}

const centerX = (r: DOMRect) => r.left + r.width / 2
const centerY = (r: DOMRect) => r.top + r.height / 2

// Layout widths stay stable through spring motion and year slides.
// At fractional zoom, the actual padding box can differ from clientLeft.
function insetOf(button: HTMLElement) {
  const face = button.querySelector('span')!
  return (parseFloat(getComputedStyle(button).width) - parseFloat(getComputedStyle(face).width)) / 2 || 0
}

// Map one inset box onto another around their centres. The pad belongs
// to the stationary hit target, never the moving cursor or departure layer.
function fit(from: DOMRect, to: DOMRect, unit: ReturnType<typeof localPixels>, fromPad: number, toPad: number) {
  const dx = (centerX(from) - centerX(to)) * unit.x
  const dy = (centerY(from) - centerY(to)) * unit.y
  const sx = (from.width * unit.x - fromPad * 2) / (to.width * unit.x - toPad * 2)
  const sy = (from.height * unit.y - fromPad * 2) / (to.height * unit.y - toPad * 2)
  return `translate(${dx}px,${dy}px) scale(${sx},${sy})`
}

// Keep the real month buttons above the inert days until the selection
// reaches its destination. A second choice can then take over mid-flight.
export function useMonthTravel(title: string, value: string | undefined, reduced: boolean, disabled: boolean, min?: string, max?: string) {
  const pending = useRef<{ move: Animation; marker: HTMLElement; finish: () => void } | null>(null)
  function cancel() {
    if (!pending.current) return
    const { move, marker } = pending.current
    pending.current = null
    move.onfinish = move.oncancel = null
    move.cancel()
    marker.parentElement?.removeAttribute('data-moving')
    marker.remove()
  }
  useLayoutEffect(() => cancel, [title, value, disabled, min, max])
  // Disabling motion commits a still-valid choice immediately. A changed
  // range, value, disabled state or view has already cancelled it above.
  useLayoutEffect(() => {
    if (reduced) pending.current?.finish()
  }, [reduced])

  function choose(button: HTMLButtonElement, open: () => void) {
    const grid = button.parentElement!
    const selected = grid.querySelector('button[aria-pressed=true]')
    if (!button.animate || reduced || (!pending.current && selected === button)) {
      cancel()
      open()
      return
    }
    const previous = pending.current?.marker ?? grid.parentElement?.querySelector('.eu-month-edge')
    const from = previous?.getBoundingClientRect() ?? selected?.querySelector('span')?.getBoundingClientRect()
    const alpha = previous ? getComputedStyle(previous).opacity : from ? '1' : '0'
    const box = grid.getBoundingClientRect()
    const unit = localPixels(grid, box)
    const to = button.getBoundingClientRect()
    const pad = insetOf(button)
    const width = to.width * unit.x - 2 * pad
    const height = to.height * unit.y - 2 * pad
    cancel()
    if (width <= 0 || height <= 0) return open()
    const marker = button.ownerDocument.createElement('div')
    marker.className = 'eu-month-cursor'
    marker.setAttribute('aria-hidden', 'true')
    grid.setAttribute('data-moving', '')
    grid.append(marker)
    Object.assign(marker.style, {
      left: (to.left - box.left) * unit.x + pad + 'px',
      top: (to.top - box.top) * unit.y + pad + 'px',
      width: width + 'px', height: height + 'px',
    })
    const transform = from ? fit(from, to, unit, 0, pad) : 'none'
    const move = marker.animate([
      { transform, opacity: alpha }, { transform: 'none', opacity: '1' },
    ], { duration: previous ? 135 : 155, easing: 'cubic-bezier(.24,.65,.25,1)', fill: 'both' })
    const finish = () => {
      if (pending.current?.move !== move) return
      if (!button.isConnected || button.matches(':disabled') || button.closest('[data-exiting]')) return cancel()
      // Keep the last frame painted until React commits the new grid.
      move.onfinish = move.oncancel = null
      open()
    }
    pending.current = { move, marker, finish }
    move.onfinish = move.oncancel = finish
  }
  return { choose, cancel }
}

export const revealTiming = (interrupted: boolean) => ({
  fill: 'backwards' as const, duration: interrupted ? 280 : 420, easing: 'cubic-bezier(.34,.02,.18,1)',
})

// The title and the year grid use the same two endpoints in either direction.
// Capture before React changes the title, including a partially travelled label.
export function useMonthReveal(header: RefObject<HTMLElement | null>, choosing: boolean, value: string | undefined, reduced: boolean) {
  const origin = useRef<Origin | null>(null)
  useLayoutEffect(() => {
    const source = origin.current
    origin.current = null
    if (!source || reduced) return
    const bar = header.current
    const calendar = bar?.parentElement
    const grid = calendar?.querySelector<HTMLElement>('.eu-month-grid')
    if (!grid?.animate || !calendar || !bar) return
    const { folding, interrupted } = source
    const button = calendar.querySelector<HTMLElement>('.eu-month-options [aria-pressed=true]')
    const label = folding ? button?.querySelector('span') : bar.querySelector<HTMLElement>('[data-part=month]')
    if (!label) return

    const cell = button?.getBoundingClientRect() ?? source.cell
    const box = grid.getBoundingClientRect()
    const to = label.getBoundingClientRect()
    if (!box.width || !box.height) return
    const timing = revealTiming(!!interrupted)
    const unit = localPixels(grid, box)
    const pad = button ? insetOf(button) : source.inset
    const barHeight = bar.offsetHeight
    const x = (centerX(source.label) - centerX(to)) * unit.x
    const y = (centerY(source.label) - centerY(to)) * unit.y
    const moves = [label.animate([
      { transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' },
    ], timing)]
    if (folding) {
      for (const item of calendar.querySelectorAll<HTMLElement>('.eu-month-options button:not([aria-pressed=true]) span')) {
        moves.push(item.animate([{ opacity: interrupted?.namesAlpha ?? '0' }, { opacity: '1' }], {
          duration: 145, delay: interrupted ? 65 : 185, fill: 'backwards', easing: 'ease-out',
        }))
      }
    }
    const edges = [
      (cell.top - box.top) * unit.y, (box.right - cell.right) * unit.x,
      (box.bottom - cell.bottom) * unit.y, (cell.left - box.left) * unit.x,
    ]
    const inset = edges.map(n => Math.max(0, n + pad) + 'px').join(' ')
    const small = { clipPath: `inset(${inset} round 10px)`, opacity: '0' }
    const large = { clipPath: 'inset(-2px round 0px)', opacity: '1' }
    const start = interrupted ? { clipPath: interrupted.clipPath, opacity: interrupted.opacity } : folding ? large : small
    moves.push(grid.animate([start, folding ? small : large], {
      ...timing, duration: timing.duration - 60, delay: folding || interrupted ? 0 : 60, fill: 'both',
    }))

    // Only text is duplicated during departure. The real day grid stays inert
    // while the month options are active, even during an interrupted fold.
    const layer = calendar.ownerDocument.createElement('div')
    layer.className = 'eu-month-departure'
    layer.setAttribute('aria-hidden', 'true')
    if (source.names) {
      if (interrupted) source.names.style.opacity = interrupted.namesAlpha
      layer.append(source.names)
    }
    const edge = calendar.ownerDocument.createElement('div')
    edge.className = 'eu-month-edge'
    layer.append(edge)
    layer.style.top = barHeight + 'px'
    calendar.append(layer)
    if (folding) calendar.dataset.folding = ''
    const surface = (rect: DOMRect, inset: number, opacity: string) => ({
      transform: fit(rect, box, unit, inset, 0),
      borderRadius: inset ? '32px / 47px' : '12px', opacity,
    })
    const tile = surface(cell, pad, '1')
    const full = surface(box, 0, '0')
    const initial = source.cursor ? surface(source.cursor.rect, 0, source.cursor.alpha)
      : interrupted ? surface(interrupted.edge, 0, interrupted.alpha) : folding ? full : tile
    const expand = edge.animate([initial, folding ? tile : full], { ...timing, fill: 'forwards' })
    const clear = () => {
      delete calendar.dataset.folding
      layer.remove()
      for (const move of moves) move.cancel()
    }
    expand.onfinish = expand.oncancel = clear
    return () => {
      expand.onfinish = expand.oncancel = null
      expand.cancel()
      clear()
    }
  }, [header, reduced, choosing, value])

  return (button?: HTMLButtonElement) => {
    if (reduced) return
    const bar = header.current
    const calendar = bar?.parentElement
    const grid = calendar?.querySelector<HTMLElement>('.eu-month-grid')
    const label = button ? button.querySelector('span') : bar?.querySelector('[data-part=month]')
    if (!bar || !calendar || !grid || !label) return
    const edge = calendar.querySelector('.eu-month-edge')
    const cursor = calendar.querySelector('.eu-month-cursor')
    const sibling = button ? calendar.querySelector('.eu-month-options button:not([aria-pressed=true]) span')
      : calendar.querySelector('.eu-month-names')
    const offset = button && sibling && calendar.dataset.paging === 'year' ? getComputedStyle(sibling).translate : undefined
    origin.current = {
      folding: !button,
      cursor: cursor ? { rect: cursor.getBoundingClientRect(), alpha: getComputedStyle(cursor).opacity } : undefined,
      label: label.getBoundingClientRect(),
      cell: (button ?? grid).getBoundingClientRect(),
      inset: button ? insetOf(button) : 0,
      names: button ? departingNames(button, offset) : undefined,
      interrupted: edge ? {
        namesAlpha: sibling ? getComputedStyle(sibling).opacity : '0',
        edge: edge.getBoundingClientRect(), alpha: getComputedStyle(edge).opacity,
        clipPath: getComputedStyle(grid).clipPath, opacity: getComputedStyle(grid).opacity,
      } : undefined,
    }
  }
}
