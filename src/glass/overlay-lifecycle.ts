'use client'

import { useCallback, useLayoutEffect, useRef } from 'react'
import { usePreventScroll } from 'react-aria/usePreventScroll'

/** Mounted inside the actual portal, including its retained exit frames. */
export function GlassOverlayScrollLock() {
  usePreventScroll()
  return null
}

const milliseconds = (value: string) => {
  const amount = Number.parseFloat(value) || 0
  return value.trim().endsWith('ms') ? amount : amount * 1000
}

function longestTiming(properties: string, durations: string, delays: string) {
  const lengths = durations.split(',').map(milliseconds)
  const offsets = delays.split(',').map(milliseconds)
  return Math.max(0, ...properties.split(',').map((property, index) =>
    property.trim() && property.trim() !== 'none' ? lengths[index % lengths.length] + offsets[index % offsets.length] : 0))
}

/**
 * React Aria's public onExit promise retains both material and shade. Its own
 * animation detection only accepts `running`; WebKit can initially report a
 * pending animation, or an empty list until the next frame. Follow the same
 * native-animation check as HeroUI's overlay hold, without fading the lens.
 */
export function useGlassOverlayAnimations(isOpen: boolean) {
  const pending = useRef<{ entering: boolean; finish: () => void } | undefined>(undefined)
  useLayoutEffect(() => {
    if (pending.current && pending.current.entering !== isOpen) pending.current.finish()
  }, [isOpen])
  useLayoutEffect(() => () => pending.current?.finish(), [])

  const waitForSurfaces = useCallback((overlay: HTMLElement, entering: boolean): Promise<void> | undefined => {
    pending.current?.finish()
    const win = overlay.ownerDocument.defaultView
    if (!win) return
    // Only the two exit surfaces matter. Controls inside the dialog can have
    // unrelated, ongoing animations and must not keep a dismissed modal alive.
    const targets = Array.from(overlay.children).filter((node): node is HTMLElement =>
      node instanceof HTMLElement && node.matches('.eu-glass-shade, .dk-dialog'))
    const animations = () => targets.flatMap(node => typeof node.getAnimations === 'function'
      ? node.getAnimations().filter(animation => animation.pending || animation.playState === 'running'
        || String(animation.playState) === 'pending') : [])
    const duration = Math.max(0, ...targets.map(node => {
      const style = win.getComputedStyle(node)
      return Math.max(longestTiming(style.animationName, style.animationDuration, style.animationDelay),
        longestTiming(style.transitionProperty, style.transitionDuration, style.transitionDelay))
    }))
    const current = animations()
    if (current.length === 0 && duration === 0) return

    return new Promise<void>(resolve => {
      let settled = false
      let frame: number | undefined
      let timeout: number | undefined
      const finish = () => {
        if (settled) return
        settled = true
        if (frame !== undefined) win.cancelAnimationFrame(frame)
        if (timeout !== undefined) win.clearTimeout(timeout)
        overlay.removeEventListener('animationend', onAnimationDone)
        overlay.removeEventListener('animationcancel', onAnimationDone)
        overlay.removeEventListener('transitionend', onAnimationDone)
        overlay.removeEventListener('transitioncancel', onAnimationDone)
        if (pending.current?.finish === finish) pending.current = undefined
        resolve()
      }
      const waitFor = (active: Animation[]) => {
        // A cancelled exit must settle too, so reopening/unmounting cannot leave
        // an old promise retaining the portal. RAC ignores stale exits on reopen.
        void Promise.allSettled(active.map(animation => animation.finished)).then(finish)
      }
      const onAnimationDone = (event: Event) => {
        if (!targets.includes(event.target as HTMLElement) || animations().length) return
        finish()
      }
      pending.current = { entering, finish }
      if (current.length) {
        waitFor(current)
        return
      }
      overlay.addEventListener('animationend', onAnimationDone)
      overlay.addEventListener('animationcancel', onAnimationDone)
      overlay.addEventListener('transitionend', onAnimationDone)
      overlay.addEventListener('transitioncancel', onAnimationDone)
      // The computed duration is a fallback only when a browser never exposes
      // the native animation. Normal completion is driven by animation.finished.
      timeout = win.setTimeout(finish, duration + 50)
      frame = win.requestAnimationFrame(() => {
        const next = animations()
        if (next.length) {
          if (timeout !== undefined) win.clearTimeout(timeout)
          waitFor(next)
        }
      })
    })
  }, [])
  const onEnter = useCallback((element: HTMLElement) => waitForSurfaces(element, true), [waitForSurfaces])
  const onExit = useCallback((element: HTMLElement) => waitForSurfaces(element, false), [waitForSurfaces])
  return { onEnter, onExit }
}
