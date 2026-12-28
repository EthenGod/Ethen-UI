'use client'
import { createContext, useContext, useState, type ComponentType, type ReactNode } from 'react'

export type Direction = 'ltr' | 'rtl'
export interface DirectionProviderProps { dir: Direction; children: ReactNode }
export const DirectionContext = createContext<Direction | undefined>(undefined)
// A theme can route its existing overlays here. A standalone direction scope
// uses only the browser and React, without importing any overlay framework.
export const DirectionPortals = createContext<ComponentType<{container: HTMLElement | null; children: ReactNode}> | null>(null)
export function useDirection() { return useContext(DirectionContext) ?? 'ltr' }

export function DirectionProvider({dir, children}: DirectionProviderProps) {
  const Portals = useContext(DirectionPortals)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  return <DirectionContext.Provider value={dir}>
    <div dir={dir} ref={Portals ? setHost : undefined} style={{display:'contents'}}>
      {Portals ? <Portals container={host}>{children}</Portals> : children}
    </div>
  </DirectionContext.Provider>
}
