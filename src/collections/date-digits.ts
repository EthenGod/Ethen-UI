import { useContext, useLayoutEffect, useRef } from 'react'
import { ThemeMotionContext } from '../lib/theme-motion.js'

// Leave the contenteditable text and selection entirely to DateSegment.
// A short-lived, non-interactive sibling measures the same proportional glyphs.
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

    // On interruption retain the last painted positions of surviving digits.
    const old = host.lastElementChild ?? line(host, before)
    const next = line(host, text)
    const prior = Array.from(old.children)
    const positions = prior.map(el => el.getBoundingClientRect().left)
    const opacity = prior.map(el => Number(getComputedStyle(el).opacity))
    const targets = Array.from(next.children, el => el.getBoundingClientRect().left)
    const fade = { duration: 165, easing: 'ease-in-out', fill: 'both' } as const
    const moves: Animation[] = []
    // Match from the units side unless a leading digit survives (1 → 10).
    const offset = before.startsWith(text) || text.startsWith(before) ? 0 : before.length - text.length
    for (const [i, el] of Array.from(next.children).entries()) {
      const j = i + offset
      if (before[j] !== text[i]) {
        moves.push(el.animate([{ opacity: 0 }, { opacity: 1 }], fade))
        continue
      }
      // Hide the duplicate in place. Removing it would recenter the outgoing digits.
      prior[j].setAttribute('data-retained', '')
      if (opacity[j] < 1) moves.push(el.animate([{ opacity: opacity[j] }, { opacity: 1 }], fade))
      const dx = positions[j] - targets[i]
      if (Math.abs(dx) > .01) moves.push(el.animate([
        { transform: 'translateX(' + dx + 'px)' }, { transform: 'translateX(0)' },
      ], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' }))
    }
    for (const [j, el] of prior.entries()) {
      if (!el.hasAttribute('data-retained')) moves.push(el.animate([{ opacity: opacity[j] }, { opacity: 0 }], fade))
    }
    void Promise.allSettled(moves.map(move => move.finished)).then(() => {
      // Earlier outgoing glyphs finish their own fade even on a rapid reversal.
      old.remove()
      if (host.lastElementChild === next) host.replaceChildren()
    })
  }, [text, reduced])
  return ref
}
