import { useLayoutEffect, useRef } from 'react'
import { digitShift } from '../lib/digit-alignment.js'
import { localPixels } from './date-space.js'
import { useStaticMotion } from '../lib/theme-motion.js'

// Intl positional numerals are decimal digits or the ten hanidec glyphs.
// Keep month names, era labels and placeholders in their native text layer.
const positional = /^[\p{Decimal_Number}〇一二三四五六七八九]+$/u

// The real text stays in place. Only the aria-hidden ink moves.
function line(host: HTMLElement, value: string[], shift: number, reuse?: HTMLElement | null, size = value.length) {
  const row = reuse ?? host.ownerDocument.createElement('span')
  row.removeAttribute('data-offset')
  row.style.translate = shift ? shift + 'em' : ''
  while (row.childElementCount > size) row.lastElementChild!.remove()
  for (let i = 0; i < size; i++) {
    const existing = row.children[i] as HTMLElement | undefined
    const glyph = existing ?? host.ownerDocument.createElement('span')
    glyph.removeAttribute('data-retained')
    glyph.removeAttribute('style')
    const digit = value[i] ?? ' '
    if (glyph.dataset.digit !== digit) glyph.dataset.digit = digit
    if (!existing) row.append(glyph)
  }
  if (!row.parentNode) host.append(row)
  return row
}

function sample(row: Element, origin: DOMRect | null, unit: number) {
  return Array.from(row.children, (el, index) => ({
    digit: el.getAttribute('data-digit') ?? '',
    x: origin ? (el.getBoundingClientRect().left - origin.left) * unit : index - row.childElementCount,
  }))
}

export function useDateDigits(text: string, figures: 'proportional' | 'tabular' = 'proportional') {
  const reduced = useStaticMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const previous = useRef(text)
  const playing = useRef<Animation[]>([])
  const spare = useRef<HTMLElement | null>(null)
  function stop() {
    for (const move of playing.current) move.cancel()
    playing.current = []
  }
  useLayoutEffect(() => stop, [])
  const lastChange = useRef(-Infinity)
  useLayoutEffect(() => {
    const host = ref.current
    const before = previous.current
    previous.current = text
    if (!host) return
    if (reduced || before === text || !positional.test(before) || !positional.test(text) ||
      !host.animate || !CSS.supports('selector(:has(*))')) {
      stop()
      host.replaceChildren()
      spare.current = null
      return
    }

    // Astral digits (such as mathematical bold) still occupy one place.
    const previousDigits = Array.from(before)
    const digits = Array.from(text)
    // Sample both sides of an interrupted blend before replacing either.
    // The tear-off moves the whole tabular slot. In the field, sample
    // each line at the same optical center as its native text.
    const tabular = figures === 'tabular'
    const current = host.lastElementChild as HTMLElement | null ??
      line(host, previousDigits, tabular ? 0 : digitShift(before))
    const outgoing = current.previousElementSibling as HTMLElement | null
    const next = line(host, digits, tabular ? 0 : digitShift(text), spare.current)
    // Count fixed-width calendar slots from the right so both layers
    // follow the ones column as the month grows from 9 to 10 or back.
    const unit = tabular ? 'ch' : 'px'
    const origin = tabular ? null : host.getBoundingClientRect()
    const pixel = origin ? localPixels(host, origin).x : 1
    const prior = sample(current, origin, pixel)
    const older = outgoing ? sample(outgoing, origin, pixel) : []
    const targets = sample(next, origin, pixel)
    // Keep most of the new shape readable at wheel speed, but leave room
    // for a visible blend. As input slows, return to the full transition.
    const now = Number(host.ownerDocument.timeline?.currentTime ?? performance.now())
    const interval = now - lastChange.current
    lastChange.current = now
    const speed = outgoing ? Math.min(1, Math.max(0, (145 - interval) / 125)) : 0
    const initial = outgoing ? .52 + .10 * speed : 0
    const fade = {
      duration: 145 - 45 * speed,
      easing: outgoing ? 'cubic-bezier(.3,.08,.36,1)' : 'ease-in-out',
      fill: 'both',
    } as const
    // Read the live opacity only for a reversal to a still visible glyph.
    const previousOffset = Number(outgoing?.getAttribute('data-offset') ?? 0)
    const moves: Animation[] = []
    // Align decimal places except when typing a prefix (1 → 10).
    const prefix = !tabular && (before.startsWith(text) || text.startsWith(before))
    const offset = prefix ? 0 : previousDigits.length - digits.length
    // Reserve a place for each side, including a digit being retyped (20 → 2 → 21).
    const start = Math.min(0, -offset)
    const returning = prior.map((glyph, j) => {
      const digit = digits[j - offset]
      return digit && digit !== glyph.digit && digit === older[j + previousOffset]?.digit
        ? Number(getComputedStyle(current.children[j]).opacity)
        : 1
    })
    // Sample live positions and reversal opacity first. Recycle the foreground
    // as the retiring layer and keep at most one detached line for the next tick.
    stop()
    playing.current = moves
    outgoing?.remove()
    spare.current = outgoing
    const old = line(host, previousDigits, 0, current, Math.max(previousDigits.length, digits.length))
    old.dataset.offset = String(-start)
    for (const [index, glyph] of Array.from(old.querySelectorAll('span')).entries()) {
      const i = index + start
      const j = i + offset
      const currentGlyph = prior[j]
      const fadingGlyph = older[j + previousOffset]
      const digit = digits[i]
      // Always retire the immediately preceding value. Repeatedly picking
      // the brightest layer would keep a stale numeral across many steps.
      const retained = currentGlyph?.digit === digit && !!digit
      const kept = retained ? currentGlyph : fadingGlyph?.digit === digit ? fadingGlyph : undefined
      const source = retained ? undefined : currentGlyph ?? (kept ? undefined : fadingGlyph)
      const residue = source ? Math.min(returning[j] ?? 1, 1 - initial) : 0
      const x = source?.x ?? kept?.x ?? 0
      if (tabular) glyph.style.right = (-x - 1) + unit
      else glyph.style.left = x + unit
      if (source) {
        glyph.setAttribute('data-digit', source.digit)
        moves.push(glyph.animate([{ opacity: residue }, { opacity: 0 }], fade))
      } else glyph.setAttribute('data-retained', '')
      if (!digit) continue
      const el = next.children[i]
      const alpha = source || kept ? 1 - residue : initial
      if (alpha < 1) moves.push(el.animate([{ opacity: alpha }, { opacity: 1 }], fade))
      const dx = kept ? kept.x - targets[i].x : 0
      if (Math.abs(dx) > .01) moves.push(el.animate([
        { transform: 'translateX(' + dx + unit + ')' }, { transform: 'translateX(0)' },
      ], { duration: 155, easing: 'cubic-bezier(.2,.8,.2,1)' }))
    }
    void Promise.allSettled(moves.map(move => move.finished)).then(() => {
      // Reused nodes are not a generation token. A cancelled promise may
      // settle after a later wheel packet has brought the same node back.
      if (playing.current === moves) {
        stop()
        host.replaceChildren()
        spare.current = next
      }
    })
  }, [text, reduced, figures])
  return ref
}
