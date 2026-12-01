import { createContext, useContext, type ReactNode } from 'react'

/** Preview-only composition: expanded examples must escape the inspector lens. */
export const GalleryOverlayHostContext = createContext<HTMLElement | null>(null)
const InspectorPortalContext = createContext<HTMLElement | null>(null)

export function InspectorPortalBoundary({ children }: { children: ReactNode }) {
  const host = useContext(GalleryOverlayHostContext)
  return <InspectorPortalContext.Provider value={host}>{children}</InspectorPortalContext.Provider>
}

/** Null in the normal gallery; the sibling material host inside an inspector. */
export function useInspectorPortalTarget() { return useContext(InspectorPortalContext) }
