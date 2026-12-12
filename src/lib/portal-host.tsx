'use client'

import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider'

const PortalReady = createContext(true)

// A dialog opened at mount must establish its focus scope and outside
// isolation in the final host. Moving an open portal from body can leave
// the whole app inert. Only defer the overlay, never the trigger or page.
export function PortalHost({ container, children }: { container: HTMLElement | null; children: ReactNode }) {
  const getContainer = useCallback(() => container, [container])
  return <PortalReady.Provider value={container != null}>
    <UNSAFE_PortalProvider getContainer={getContainer}>{children}</UNSAFE_PortalProvider>
  </PortalReady.Provider>
}

export function usePortalReady(target?: Element | null) {
  const ready = useContext(PortalReady)
  return ready || target != null
}
