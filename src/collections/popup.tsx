'use client'

import { useLayoutEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { useEffectEvent } from '@react-aria/utils'
import { Popover, type PopoverProps } from 'react-aria-components/Popover'
import { useOverlayInput, OverlayScrollLock } from '../lib/overlay-input.js'
import { finishInterruptedExit } from '../lib/overlay-exit.js'
import { usePortalReady } from '../lib/portal-host.js'

// Empty menus and disabled fields cannot accept input. Close them once
// without removing the trigger or losing a controlled host’s open request.
export function usePopupVisibility(available: boolean, controlled?: boolean, onChange?: (open: boolean) => void) {
  const [local, setLocal] = useState(false)
  const requested = controlled ?? local
  const open = available && requested
  const wasOpen = useRef(false)
  const change = useEffectEvent((next: boolean) => {
    // Choosing can both request a close and make the trigger unavailable
    // in the same update. Notify once, including a synchronous host update.
    if (!available && (next || !wasOpen.current)) return
    if (!next) wasOpen.current = false
    if (controlled === undefined) setLocal(next)
    onChange?.(next)
  })
  useLayoutEffect(() => {
    if (wasOpen.current && !available && requested) change(false)
    wasOpen.current = open
  })
  return [open, change] as const
}

// Observe the same exit as React Aria, including transitions cancelled
// before the next paint or even before a MutationObserver callback.
function ExitGuard({ surface, recover }: { surface: RefObject<HTMLDivElement | null>; recover: () => void }) {
  useLayoutEffect(() => {
    const node = surface.current
    if (!node?.getAnimations) return
    // Latch the closing animation once. The shorter selection slide can
    // then finish without cancelling the exit or disabling hover on reuse.
    const picking = node.querySelector('[data-day-slide]')
    if (picking) node.dataset.dayExit = ''
    let current = true
    void finishInterruptedExit(node, () => current && surface.current === node, recover)
    return () => {
      current = false
      if (picking) delete node.dataset.dayExit
    }
  }, [surface, recover])
  return null
}

// A controlled reopen can remove a command or recycle a day cell for a
// different date. Prefer the current roving stop over its old DOM position.
function resumeFocus(shell: HTMLElement, previous?: HTMLElement) {
  if (previous && shell.contains(previous) && !previous.closest('[disabled], [inert], [aria-disabled=true]') &&
      !previous.matches('.eu-day[tabindex="-1"]')) return previous
  return shell.querySelector<HTMLElement>(
    '.eu-command[tabindex="0"], .eu-month-options button[aria-pressed=true]:enabled, .eu-day-view:not([inert]) .eu-day[tabindex="0"]',
  )
    ?? shell.querySelector<HTMLElement>('.eu-commands, .eu-month-title, .eu-glass-popover')
}

export function CollectionPopup({ children, ...props }: Omit<PopoverProps, 'children'> & { children: React.ReactNode | ((exiting: boolean) => React.ReactNode) }) {
  // A rejected exit leaves the closed Popover mounted and the page
  // inert. Discard only that instance, preserving its trigger state.
  const [instance, recover] = useReducer((id: number) => id + 1, 0)
  const surface = useRef<HTMLDivElement>(null)
  const ref = useOverlayInput(surface, resumeFocus)
  if (!usePortalReady()) return null
  return <Popover key={instance} placement="bottom start" offset={6} containerPadding={10} {...props} ref={ref}
    className="eu-collection-popup">
    {({ isExiting }) => <>
      <OverlayScrollLock />
      {typeof children === 'function' ? children(isExiting) : children}
      {isExiting && <ExitGuard surface={surface} recover={recover} />}
    </>}
  </Popover>
}
