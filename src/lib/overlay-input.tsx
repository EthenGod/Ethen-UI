'use client'

import { mergeRefs, useEffectEvent } from '@react-aria/utils'
import { useCallback, useMemo, type MouseEvent, type ReactNode, type Ref } from 'react'
import { usePreventScroll } from 'react-aria/usePreventScroll'
import { releaseDetachedTransitions } from './detached-transitions.js'

/** Keep the original lock through the last visible frame of the portal. */
export function OverlayScrollLock() {
  usePreventScroll()
  return null
}

export function withScrollLock<T>(children: ReactNode | ((values: T) => ReactNode)) {
  return (values: T) => <>
    <OverlayScrollLock />
    {typeof children === 'function' ? children(values) : children}
  </>
}

// A non-dismissable backdrop must not blur the safe action. FocusScope
// would restore it on the next frame, leaving Escape on the body until then.
export function keepDialogFocus(event: MouseEvent<HTMLElement>) {
  const target = event.target as Element
  if (event.currentTarget.contains(target) && !target.closest('[role="dialog"], [role="alertdialog"]')) {
    event.preventDefault()
  }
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
    let dismissed = false
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || event.defaultPrevented ||
          (event.target !== origin && event.target !== doc.body) ||
          !dialog.isConnected || dialog.closest('[data-exiting], [inert], [hidden], [aria-hidden="true"]')) return
      // showModal() makes its background implicitly inert. If focus slips
      // to the body, let the browser dismiss the native modal above us.
      if (event.target === doc.body) {
        for (const modal of doc.querySelectorAll('dialog:modal')) if (!modal.contains(dialog)) return
      }
      event.preventDefault()
      event.stopPropagation()
      dismissed = true
      dismiss()
    }
    const stop = () => {
      doc.removeEventListener('keydown', escape, true)
      dialog.removeEventListener('focusin', stop, true)
    }
    doc.addEventListener('keydown', escape, true)
    dialog.addEventListener('focusin', stop, true)
    return () => {
      stop()
      // Inert can have displaced the opener before FocusScope became
      // active. Give normal restoration priority and never steal focus.
      const win = doc.defaultView
      if (!dismissed || !win || !(origin instanceof win.HTMLElement) || origin === doc.body) return
      win.requestAnimationFrame(() => {
        if (!dialog.isConnected && origin.isConnected && doc.activeElement === doc.body &&
            !origin.closest('[data-exiting], [inert], [hidden], [aria-hidden="true"]')) {
          origin.focus({ preventScroll: true })
        }
      })
    }
  }, [dismiss])
}

// An inline consumer ref can be replaced midway through the same exit.
// Keep the focus target tied to the actual shell across that replacement.
type FocusTargets = { parent?: HTMLElement, previous?: HTMLElement }
const focusTargets = new WeakMap<HTMLElement, FocusTargets>()

function focusFor(shell: HTMLElement, HtmlElement: typeof HTMLElement) {
  const saved = focusTargets.get(shell)
  if (saved) return saved
  const origin = shell.ownerDocument.activeElement
  const targets: FocusTargets = {}
  if (origin instanceof HtmlElement && !shell.contains(origin) &&
      origin.closest('[role="dialog"], [role="alertdialog"], dialog[open]')) {
    targets.parent = origin
  }
  focusTargets.set(shell, targets)
  return targets
}

type ResumeFocus = (shell: HTMLElement, previous?: HTMLElement) => HTMLElement | null

// Keep the shell in place for the exit animation and hit testing. The controls
// it contains can no longer accept a press or submit their old form.
function watchExit(shell: HTMLElement, resume?: ResumeFocus) {
  const doc = shell.ownerDocument
  const HtmlElement = doc.defaultView?.HTMLElement ?? HTMLElement
  const muted = new Set<HTMLElement>()
  const focus = focusFor(shell, HtmlElement)
  let temporaryTabIndex = false
  function suppress(event: Event) {
    event.preventDefault()
    event.stopPropagation()
  }
  // A closing portal is no longer in the overlay stack. Intercept only a
  // press on this surface before the parent's document-level outside handler.
  function shield(event: Event) {
    if (event.composedPath().includes(shell)) suppress(event)
  }
  function reset() {
    if (temporaryTabIndex && shell.getAttribute('tabindex') === '-1') shell.removeAttribute('tabindex')
    temporaryTabIndex = false
    doc.defaultView?.removeEventListener('pointerdown', shield, true)
    shell.removeEventListener('click', suppress, true)
    for (const child of muted) child.inert = false
    muted.clear()
  }
  // The focus scope can blur its active descendant in the same commit
  // that marks the panel as exiting, before the observer can read it.
  function remember(event: FocusEvent) {
    if (shell.hasAttribute('data-exiting') && event.target instanceof HtmlElement && event.target !== shell) {
      focus.previous ??= event.target
    }
  }
  function sync() {
    if (!shell.hasAttribute('data-exiting')) {
      const { previous } = focus
      const reopening = muted.size > 0 || !!previous
      reset()
      delete focus.previous
      const active = doc.activeElement
      if (reopening && (active === doc.body || active === shell || active?.closest('[inert]'))) {
        const target = resume ? resume(shell, previous) : previous
        if (target && shell.contains(target)) target.focus({ preventScroll: true })
      }
      return
    }
    doc.defaultView?.addEventListener('pointerdown', shield, true)
    shell.addEventListener('click', suppress, true)
    const active = doc.activeElement
    for (const child of shell.children) {
      if (child instanceof HtmlElement && !child.inert) {
        child.inert = true
        muted.add(child)
      }
    }
    if (active instanceof HtmlElement && shell.contains(active)) {
      focus.previous ??= active
      // A parent dialog may still run its delayed accessibility focus pass.
      // Keep focus in the closing scope so its trigger can be restored.
      if (active !== shell && focus.parent) {
        if (!shell.hasAttribute('tabindex')) {
          shell.tabIndex = -1
          temporaryTabIndex = true
        }
        shell.focus({ preventScroll: true })
      }
      if (active !== shell && doc.activeElement === active) active.blur()
    }
  }
  shell.addEventListener('focusout', remember)
  const observer = new MutationObserver(sync)
  observer.observe(shell, { attributes: true, attributeFilter: ['data-exiting'], childList: true })
  sync()
  return () => {
    observer.disconnect()
    shell.removeEventListener('focusout', remember)
    releaseDetachedTransitions()
    // An outer dialog's delayed entry focus can run before the next-frame
    // focus restoration. Hand control back after detachment if it is still free.
    const parentTrigger = focus.parent
    if (parentTrigger && shell.contains(doc.activeElement)) {
      queueMicrotask(() => {
        if (!shell.isConnected && parentTrigger.isConnected && doc.activeElement === doc.body &&
            !parentTrigger.closest('[inert], [hidden], [data-exiting], [aria-hidden="true"]')) {
          parentTrigger.focus({ preventScroll: true })
        }
      })
    }
    reset()
  }
}

export function useOverlayInput<T extends HTMLElement>(ref?: Ref<T>, resume?: ResumeFocus) {
  return useMemo(() => mergeRefs<T>(ref, node => node ? watchExit(node, resume) : undefined), [ref, resume])
}
