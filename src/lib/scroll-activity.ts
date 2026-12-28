/*! ScrollArea adapted from EthenGod/Desktop-UI-Kit, revision
 * 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. GPL-3.0-only. */
import { secondaryScrollDistance } from './scroll-distance.js'

// One deadline per series of scroll events instead of one new timer per frame.
export function scrollActivity(win: Window, onIdle: () => void, entering?: () => Animation | undefined) {
  let until = 0
  let timer: number | undefined
  let releaseFrame: number | undefined

  function cancelRelease() {
    if (releaseFrame === undefined) return
    win.cancelAnimationFrame(releaseFrame)
    releaseFrame = undefined
  }

  function check() {
    const remaining = until - win.performance.now()
    if (remaining > 0) {
      timer = win.setTimeout(check, remaining)
      return
    }
    timer = undefined
    // On a busy renderer the deadline can pass before the first visible
    // frame. Finish the actual entry before reversing it, even on a wheel tap.
    const effect = !win.document.hidden && entering?.()
    if (!effect || effect.playState !== 'running' || effect.playbackRate <= 0) return onIdle()
    const release = () => {
      releaseFrame = undefined
      onIdle()
    }
    const settle = () => {
      const moving = effect.playState === 'running' && effect.playbackRate > 0
      releaseFrame = win.requestAnimationFrame(moving ? settle : release)
    }
    releaseFrame = win.requestAnimationFrame(settle)
  }

  return {
    touch() {
      cancelRelease()
      until = win.performance.now() + 500
      if (timer === undefined) timer = win.setTimeout(check, 500)
    },
    cancel() {
      cancelRelease()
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

  function setTravel(active: boolean) {
    revealed = active
    rail.toggleAttribute('data-scroll-travel', active)
    // Matching the frame directly avoids invalidating the list with :has().
    frame.toggleAttribute(attribute, active)
  }
  const travel = scrollActivity(win, () => {
    origin = previous
    setTravel(false)
  }, () => revealed ? frame.getAnimations?.().find(
    animation => 'transitionProperty' in animation && animation.transitionProperty === reveal) : undefined)
  function scrolled() {
    const current = offset()
    if (current === previous) return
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
    setTravel(false)
  }
}
