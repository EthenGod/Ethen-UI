/*! ScrollArea adapted from EthenGod/Desktop-UI-Kit, revision
 * 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. GPL-3.0-only. */
import { secondaryScrollDistance } from './scroll-distance.js'

// One deadline per series of scroll events instead of one new timer per frame.
export function scrollActivity(win: Window, onIdle: () => void) {
  let until = 0
  let timer: number | undefined

  function check() {
    const remaining = until - win.performance.now()
    if (remaining > 0) {
      timer = win.setTimeout(check, remaining)
      return
    }
    timer = undefined
    onIdle()
  }

  return {
    touch() {
      until = win.performance.now() + 500
      if (timer === undefined) timer = win.setTimeout(check, 500)
    },
    cancel() {
      win.clearTimeout(timer)
      timer = undefined
    },
  }
}

/** Each axis reveals on actual scroll distance and owns its own exit. */
export function observeScrollTravel(view: HTMLElement, rail: HTMLElement, vertical: boolean) {
  const frame = view.parentElement!
  const doc = view.ownerDocument, win = doc.defaultView ?? window
  const attribute = vertical ? 'data-eu-travel-y' : 'data-eu-travel-x'
  const reveal = vertical ? '--eu-scroll-reveal-y' : '--eu-scroll-reveal-x'
  const offset = () => vertical ? view.scrollTop : view.scrollLeft
  const range = () => vertical ? view.scrollHeight - view.clientHeight : view.scrollWidth - view.clientWidth
  let origin = offset(), previous = origin
  let revealed = false
  let releaseFrame: number | undefined

  function setTravel(active: boolean) {
    revealed = active
    rail.toggleAttribute('data-scroll-travel', active)
    // Matching the frame directly avoids invalidating the list with :has().
    frame.toggleAttribute(attribute, active)
  }
  function rest() {
    releaseFrame = undefined
    origin = previous
    setTravel(false)
  }
  const travel = scrollActivity(win, () => {
    // The idle timer can expire between paints. If this axis is still
    // entering, let the thumb and gutter reach their final frame together.
    const effect = revealed && !doc.hidden && frame.getAnimations?.().find(
      animation => 'transitionProperty' in animation && animation.transitionProperty === reveal)
    if (!effect || effect.playState !== 'running' || effect.playbackRate <= 0) { rest(); return }
    const settle = () => {
      const moving = effect.playState === 'running' && effect.playbackRate > 0
      releaseFrame = win.requestAnimationFrame(moving ? settle : rest)
    }
    releaseFrame = win.requestAnimationFrame(settle)
  })
  function cancelRelease() {
    if (releaseFrame === undefined) return
    win.cancelAnimationFrame(releaseFrame)
    releaseFrame = undefined
  }
  function scrolled() {
    const current = offset()
    if (current === previous) return
    cancelRelease()
    previous = current
    // Only read layout when this axis first qualifies for reveal.
    if (!revealed && Math.abs(current - origin) >= secondaryScrollDistance && range() >= secondaryScrollDistance) {
      setTravel(true)
    }
    travel.touch()
  }
  view.addEventListener('scroll', scrolled, { passive: true })
  return () => {
    view.removeEventListener('scroll', scrolled)
    travel.cancel()
    cancelRelease()
    setTravel(false)
  }
}
