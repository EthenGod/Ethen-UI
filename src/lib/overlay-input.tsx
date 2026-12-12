'use client'

import { mergeRefs } from '@react-aria/utils'
import { useMemo, type ReactNode, type Ref } from 'react'
import { usePreventScroll } from 'react-aria/usePreventScroll'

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

// An inline consumer ref can be replaced midway through the same exit.
// Keep the focus target tied to the actual shell across that replacement.
const resume = new WeakMap<HTMLElement, HTMLElement>()

// Keep the shell in place for the exit animation and hit testing. The controls
// it contains can no longer accept a press or submit their old form.
function watchExit(shell: HTMLElement) {
  const doc = shell.ownerDocument
  const HtmlElement = doc.defaultView?.HTMLElement ?? HTMLElement
  const muted = new Set<HTMLElement>()
  function suppress(event: Event) {
    event.preventDefault()
    event.stopPropagation()
  }
  function reset() {
    shell.removeEventListener('pointerdown', suppress, true)
    shell.removeEventListener('click', suppress, true)
    for (const child of muted) child.inert = false
    muted.clear()
  }
  function sync() {
    if (!shell.hasAttribute('data-exiting')) {
      reset()
      const previous = resume.get(shell)
      resume.delete(shell)
      if (previous && shell.contains(previous) && (doc.activeElement === doc.body || doc.activeElement === shell)) {
        previous.focus({ preventScroll: true })
      }
      return
    }
    shell.addEventListener('pointerdown', suppress, true)
    shell.addEventListener('click', suppress, true)
    const active = doc.activeElement
    for (const child of shell.children) {
      if (child instanceof HtmlElement && !child.inert) {
        child.inert = true
        muted.add(child)
      }
    }
    if (active instanceof HtmlElement && shell.contains(active)) {
      if (!resume.has(shell)) resume.set(shell, active)
      if (active !== shell) active.blur()
    }
  }
  const observer = new MutationObserver(sync)
  observer.observe(shell, { attributes: true, attributeFilter: ['data-exiting'], childList: true })
  sync()
  return () => {
    observer.disconnect()
    reset()
  }
}

export function useOverlayInput<T extends HTMLElement>(ref?: Ref<T>) {
  return useMemo(() => mergeRefs<T>(ref, node => node ? watchExit(node) : undefined), [ref])
}
