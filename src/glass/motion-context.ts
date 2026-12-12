import { createContext } from 'react'

// Shared by the glass and optional motion entries. Reading the preference
// must not pull the glass renderer into an otherwise standalone animation.
export const GlassMotionContext = createContext(false)
