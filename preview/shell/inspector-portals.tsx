import { createContext } from 'react'

/** Fixed glass overlays escape the transforms of both cards and the inspector. */
export const GalleryOverlayHostContext = createContext<HTMLElement | null>(null)
