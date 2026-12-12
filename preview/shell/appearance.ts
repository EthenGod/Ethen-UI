import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { ColorMode } from '../../src/theme.js'
import { useSystemDark, useSystemReducedMotion } from '../../src/lib/media.js'

type Mode = 'light' | 'dark'

interface Reveal {
  transition: ViewTransition
  input: AbortController
  animation?: Animation
  direction: Mode
}

const palettePaint = /^(?:background-color|color|border-(?:top|right|bottom|left)-color|box-shadow|outline-color|fill|stroke|stop-color|text-decoration-color)$/

/** Change the two complete palettes at a moving boundary. Each text run keeps
 * its original contrast. The real controls and their portals remain mounted. */
export function usePreviewAppearance(preference: ColorMode, reduced: boolean) {
  const systemDark = useSystemDark(preference === 'system')
  const systemReduced = useSystemReducedMotion(!reduced)
  const target: Mode = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference
  const [displayed, setDisplayed] = useState(target)
  const shown = useRef(target)
  const requested = useRef(target)
  const active = useRef<Reveal | null>(null)
  const previousAnimations = useRef<Set<Animation> | null>(null)

  useLayoutEffect(() => {
    const previous = previousAnimations.current
    if (!previous) return
    previousAnimations.current = null
    // Settle only new colour transitions. Ongoing presses, overlay exits and
    // layout animation keep their own timelines during a preference change.
    for (const animation of document.getAnimations()) {
      if (!previous.has(animation) && animation instanceof CSSTransition && palettePaint.test(animation.transitionProperty)) animation.finish()
    }
  }, [displayed])

  useLayoutEffect(() => {
    requested.current = target
    const page = document.documentElement
    function commit(value: Mode) {
      if (shown.current === value) return
      previousAnimations.current = typeof document.getAnimations === 'function' && typeof CSSTransition !== 'undefined'
        ? new Set(document.getAnimations()) : null
      shown.current = value
      setDisplayed(value)
    }
    function stop(reveal: Reveal) {
      active.current = null
      reveal.input.abort()
      page.style.removeProperty('--eu-preview-reveal-origin')
      delete page.dataset.euThemeReveal
      reveal.transition.skipTransition()
      reveal.animation?.cancel()
    }
    const current = active.current
    const instant = reduced || systemReduced || document.visibilityState !== 'visible'
      || !document.startViewTransition || !page.animate || window.matchMedia('(forced-colors: active)').matches
    if (instant) {
      if (current) stop(current)
      commit(target)
      return
    }
    if (current) {
      if (target !== current.direction) {
        current.direction = target
        if (current.animation) current.animation.reverse()
        else { stop(current); commit(target) }
      }
      return
    }
    if (shown.current === target) return

    const button = document.querySelector('[data-eu-theme-toggle]')?.getBoundingClientRect()
    const x = Math.max(0, Math.min(innerWidth, button ? button.left + button.width / 2 : innerWidth))
    const y = Math.max(0, Math.min(innerHeight, button ? button.top + button.height / 2 : 0))
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))
    page.style.setProperty('--eu-preview-reveal-origin', `${x}px ${y}px`)
    page.dataset.euThemeReveal = 'capture'
    const transition = document.startViewTransition(() => {
      if (active.current !== reveal) return
      // Capture only the outgoing view. The new palette paints directly into
      // the live DOM, so the next click reaches its actual button or field.
      page.dataset.euThemeReveal = 'active'
      flushSync(() => commit(target))
    })
    const reveal: Reveal = { direction: target, transition, input: new AbortController() }
    active.current = reveal

    // Let another press on the theme button reverse the reveal. Other actions
    // (typing, dismissing a dialog, scrolling) need their live result at once.
    const interrupt = (event: Event) => {
      const onButton = event.target instanceof Element && event.target.closest('[data-eu-theme-toggle]')
      if (onButton && (event.type === 'pointerdown' || (event instanceof KeyboardEvent && ['Enter', ' '].includes(event.key)))) return
      stop(reveal)
      flushSync(() => commit(requested.current))
    }
    window.addEventListener('resize', interrupt, { passive: true, signal: reveal.input.signal })
    for (const type of ['pointerdown', 'keydown', 'wheel']) {
      document.addEventListener(type, interrupt, { capture: true, passive: true, signal: reveal.input.signal })
    }

    void transition.ready.then(() => {
      if (active.current !== reveal) return
      reveal.animation = page.animate({ '--eu-preview-reveal-radius': ['0px', `${radius + 10}px`] }, {
        pseudoElement: '::view-transition-old(root)',
        duration: 220, easing: 'cubic-bezier(.22,.72,.2,1)', fill: 'both',
      })
      // On a reversal the old image becomes opaque again. Restore that
      // live palette before the browser drops the outgoing snapshot.
      void reveal.animation.finished.then(() => {
        if (active.current === reveal) flushSync(() => commit(requested.current))
      }, () => {})
    }).catch(() => { /* The browser may skip a capture, for example in a hidden tab. */ })
    void transition.finished.then(() => {
      reveal.input.abort()
      reveal.animation?.cancel()
      if (active.current !== reveal) return
      active.current = null
      page.style.removeProperty('--eu-preview-reveal-origin')
      delete page.dataset.euThemeReveal
      flushSync(() => commit(requested.current))
    })
  }, [target, reduced, systemReduced])

  useLayoutEffect(() => () => {
    if (active.current) {
      active.current.input.abort()
      active.current.transition.skipTransition()
      active.current.animation?.cancel()
      active.current = null
      document.documentElement.style.removeProperty('--eu-preview-reveal-origin')
      delete document.documentElement.dataset.euThemeReveal
    }
  }, [])

  return { displayed, target }
}
