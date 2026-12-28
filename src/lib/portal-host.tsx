'use client'

import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'

import { DirectionContext, DirectionPortals, type Direction } from '../primitives/direction.js'

const PortalReady = createContext(true)

// A dialog opened at mount must establish its focus scope and outside
// isolation in the final host. Moving an open portal from body can leave
// the whole app inert. Only defer the overlay, never the trigger or page.
export function PortalHost({ container, children, dir }: { container: HTMLElement | null; children: ReactNode; dir?: string }) {
  const getContainer = useCallback(() => container, [container])
  const inherited = useContext(DirectionContext)
  const direction: Direction | undefined = dir === 'rtl' || dir === 'ltr' ? dir : inherited
  return <DirectionContext.Provider value={direction}><DirectionPortals.Provider value={PortalHost}>
    <PortalReady.Provider value={container != null}>
      <UNSAFE_PortalProvider getContainer={getContainer}>{children}</UNSAFE_PortalProvider>
    </PortalReady.Provider>
  </DirectionPortals.Provider></DirectionContext.Provider>
}

export function usePortalReady(target?: Element | null) {
  const ready = useContext(PortalReady)
  return ready || target != null
}
