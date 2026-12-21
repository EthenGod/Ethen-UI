'use client'

import { useLayoutEffect, useReducer, useRef, type RefObject } from 'react'
import { Popover, type PopoverProps } from 'react-aria-components/Popover'
import { useOverlayInput, OverlayScrollLock } from '../lib/overlay-input.js'
import { finishInterruptedExit } from '../lib/overlay-exit.js'
import { usePortalReady } from '../lib/portal-host.js'

// Observe the same exit as React Aria, including transitions cancelled
// before the next paint or even before a MutationObserver callback.
function ExitGuard({ surface, recover }: { surface: RefObject<HTMLDivElement | null>; recover: () => void }) {
  useLayoutEffect(() => {
    const node = surface.current
    if (!node?.getAnimations) return
    let current = true
    void finishInterruptedExit(node, () => current && surface.current === node, recover)
    return () => { current = false }
  }, [surface, recover])
  return null
}

export function CollectionPopup({ children, ...props }: Omit<PopoverProps, 'children'> & { children: React.ReactNode | ((exiting: boolean) => React.ReactNode) }) {
  // A rejected exit leaves the closed Popover mounted and the page
  // inert. Discard only that instance, preserving its trigger state.
  const [instance, recover] = useReducer((id: number) => id + 1, 0)
  const surface = useRef<HTMLDivElement>(null)
  const ref = useOverlayInput(surface)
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
