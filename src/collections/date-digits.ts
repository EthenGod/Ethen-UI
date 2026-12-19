import { useContext, useLayoutEffect, useRef } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Keep the editable value owned by DateSegment. Only the aria-hidden ink moves.
function line(host: HTMLElement, value: string) {
  const row = host.ownerDocument.createElement('span')
  for (const digit of value) {
    const glyph = host.ownerDocument.createElement('span')
    glyph.dataset.digit = digit
    row.append(glyph)
  }
  host.append(row)
  return row
}

function sample(row: Element, origin: number) {
  return Array.from(row.children, el => ({
    digit: el.getAttribute('data-digit') ?? '',
    x: el.getBoundingClientRect().left - origin,
    alpha: el.hasAttribute('data-retained') ? 0 : Number(getComputedStyle(el).opacity),
  }))
}

export function useDateDigits(text: string) {
  const reduced = useContext(ThemeMotionContext)
  const ref = useRef<HTMLSpanElement>(null)
  const previous = useRef(text)
  useLayoutEffect(() => {
    const host = ref.current
    const before = previous.current
    previous.current = text
    if (!host) return
    if (reduced || before === text || !/^\d+$/.test(before) || !/^\d+$/.test(text) ||
      !host.animate || !CSS.supports('selector(:has(*))') || window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) {
      host.replaceChildren()
      return
    }

    // Sample both sides of an interrupted blend before replacing either.
    const current = host.lastElementChild ?? line(host, before)
    const outgoing = current.previousElementSibling
    const next = line(host, text)
    const origin = host.getBoundingClientRect().left
    const prior = sample(current, origin)
    const older = outgoing ? sample(outgoing, origin) : []
    const targets = Array.from(next.children, el => el.getBoundingClientRect().left - origin)
    const initial = outgoing ? .82 : 0
    const fade = { duration: outgoing ? 65 : 145, easing: outgoing ? 'ease-out' : 'ease-in-out', fill: 'both' } as const
    const moves: Animation[] = []
    // Align decimal places except when typing a prefix (1 → 10).
    const offset = before.startsWith(text) || text.startsWith(before) ? 0 : before.length - text.length
    // Reserve a place for each side, including a digit being retyped (20 → 2 → 21).
    const start = Math.min(0, -offset)
    const old = line(host, ' '.repeat(Math.max(before.length, text.length)))
    host.replaceChildren(old, next)
    old.dataset.offset = String(-start)
    const previousOffset = Number(outgoing?.getAttribute('data-offset') ?? 0)
    for (const [index, glyph] of Array.from(old.querySelectorAll('span')).entries()) {
      const i = index + start
      const j = i + offset
      const currentGlyph = prior[j]
      const fadingGlyph = older[j + previousOffset]
      const digit = text[i]
      // A reversal reuses the returning glyph. For a third value replace
      // the fainter one, preserving the combined opacity at this place.
      const visible = [currentGlyph, fadingGlyph].filter(g => g && g.alpha > 0)
      const retained = currentGlyph && currentGlyph.digit === digit
      const kept = retained ? currentGlyph : visible.find(g => g.digit === digit)
      const source = retained ? undefined : visible.filter(g => g !== kept).sort((a, b) => b.alpha - a.alpha)[0]
      // At wheel speed the previous blend may not have painted a single
      // frame. Never promote its original glyph back to full opacity.
      const residue = source ? Math.min(source.alpha, 1 - initial) : 0
      const x = source?.x ?? kept?.x ?? 0
      glyph.style.left = x + 'px'
      if (source) {
        glyph.setAttribute('data-digit', source.digit)
        moves.push(glyph.animate([{ opacity: residue }, { opacity: 0 }], fade))
      } else glyph.setAttribute('data-retained', '')
      if (!digit) continue
      const el = next.children[i]
      const alpha = source || kept ? 1 - residue : initial
      if (alpha < 1) moves.push(el.animate([{ opacity: alpha }, { opacity: 1 }], fade))
      const dx = kept ? kept.x - targets[i] : 0
      if (Math.abs(dx) > .01) moves.push(el.animate([
        { transform: 'translateX(' + dx + 'px)' }, { transform: 'translateX(0)' },
      ], { duration: 155, easing: 'cubic-bezier(.2,.8,.2,1)' }))
    }
    void Promise.allSettled(moves.map(move => move.finished)).then(() => {
      if (host.lastElementChild === next) host.replaceChildren()
    })
  }, [text, reduced])
  return ref
}
