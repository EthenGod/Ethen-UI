'use client'

import { useCallback, useLayoutEffect, useRef } from 'react'
import { focusWithoutScrolling, useEffectEvent } from '@react-aria/utils'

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

// React Aria can defer virtual focus across a transition. While the modal
// is already visible, Escape can still land on its trigger (or the body).
// Stop bridging as soon as focus arrives. In-panel controls and nested
// popovers then have their usual keyboard handling, including Escape.
export function useDialogEntryEscape(onDismiss: () => void) {
  const dismiss = useEffectEvent(onDismiss)
  return useCallback((dialog: HTMLElement | null) => {
    if (!dialog) return
    const doc = dialog.ownerDocument
    const origin = doc.activeElement
    if (dialog.contains(origin)) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented ||
          (event.target !== origin && event.target !== doc.body) ||
          !dialog.isConnected || dialog.closest('[data-exiting], [inert], [hidden], [aria-hidden="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }
    const stop = () => {
      doc.removeEventListener('keydown', escape, true)
      dialog.removeEventListener('focusin', stop)
    }
    doc.addEventListener('keydown', escape, true)
    dialog.addEventListener('focusin', stop)
    return stop
  }, [dismiss])
}

// Virtual activation can defer React Aria's focus until unrelated page transitions
// finish. Keep its normal choice whenever focus has already reached a live element.
function recoverEnteredDialogFocus(overlay: HTMLElement) {
  const panel = overlay.querySelector<HTMLElement>(':scope > .dk-dialog')
  const dialog = panel?.querySelector<HTMLElement>(':scope > .eu-glass-dialog-content')
  const title = dialog?.querySelector<HTMLElement>(':scope > .dk-dialog-header h2')
  if (!panel || !dialog || !title) return
  const recover = () => {
    const doc = dialog.ownerDocument
    const active = doc.activeElement
    if (!dialog.isConnected || !doc.hasFocus() || (active && active !== doc.body && !active.closest('[inert]'))
      || title.closest('[data-entering], [data-exiting], [hidden], [inert], [aria-hidden="true"]')) return
    // An inner modal or another portal can sit above this one. Use the visible
    // panel, including a sheet on the side of the viewport, to identify its owner.
    const box = dialog.getBoundingClientRect()
    const root = dialog.getRootNode() as Document | ShadowRoot
    const hit = root.elementFromPoint?.(box.x + box.width / 2, box.y + box.height / 2)
    if (hit?.closest('[role="dialog"], [role="alertdialog"], dialog[open]') === dialog) focusWithoutScrolling(title)
  }
  // With CSS starting styles the panel's movement starts as RAC clears its
  // entering flag. Settle that local movement before focusing the visible title.
  const motion = panel.getAnimations?.().find(animation => 'transitionProperty' in animation && animation.transitionProperty === 'transform')
  if (motion) void motion.finished.then(recover, recover)
  else recover()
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
    const current = animations()
    // Native animations expose their own finished promises; only read CSS
    // timing lists when the browser has not exposed an animation yet.
    const duration = current.length ? 0 : Math.max(0, ...targets.map(node => {
      const style = win.getComputedStyle(node)
      return Math.max(longestTiming(style.animationName, style.animationDuration, style.animationDelay),
        longestTiming(style.transitionProperty, style.transitionDuration, style.transitionDelay))
    }))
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
  const onEnter = useCallback((overlay: HTMLElement) => {
    const entered = waitForSurfaces(overlay, true)
    void Promise.resolve(entered).then(() => {
      if (overlay.isConnected) overlay.ownerDocument.defaultView?.requestAnimationFrame(() => recoverEnteredDialogFocus(overlay))
    })
    return entered
  }, [waitForSurfaces])
  const onExit = useCallback((element: HTMLElement) => waitForSurfaces(element, false), [waitForSurfaces])
  return { onEnter, onExit }
}
