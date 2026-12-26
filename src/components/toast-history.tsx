'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ToastOptions } from './toast-host.js'

/** Only immutable message data belongs here. Never retain actions, DOM refs or promises. */
export type ToastRecord = Readonly<{
  id: string
  title: string
  time: number
  description?: string
  tone: Exclude<ToastOptions['tone'], undefined | 'loading'>
}>

const empty: readonly ToastRecord[] = []
export const HistoryContext = /* @__PURE__ */ createContext(empty)

export function useToastHistory() {
  return useContext(HistoryContext)
}

type Message = {
  id: string
  title?: React.ReactNode
  description?: React.ReactNode
  type?: string
  transitionStatus?: string
}

export function useRecentMessages(toasts: readonly Message[], limit: number | undefined, duration: number) {
  const [records, setRecords] = useState(empty)
  const seen = useRef(new Map<string, ToastRecord>())
  const age = Number.isFinite(duration) ? Math.max(0, duration) : 0
  const count = limit === undefined && age ? Infinity : limit && Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0

  // One expiry per provider. A sleeping tab catches up with the wall clock
  // without resurrecting old messages when a live toast is hovered.
  useEffect(() => {
    const oldest = records.at(-1)
    if (!oldest || !age) return
    const prune = () => {
      const cutoff = Date.now() - age
      setRecords(items => items.filter(item => item.time > cutoff))
    }
    const timer = setTimeout(prune, Math.max(0, Math.min(2_147_483_647, oldest.time + age - Date.now())))
    document.addEventListener('visibilitychange', prune)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', prune)
    }
  }, [records, age])

  useEffect(() => {
    if (!count) {
      seen.current.clear()
      setRecords(empty)
      return
    }
    // Compare with live messages, not the capped history. Otherwise an old
    // persistent toast could reappear as new when a newer message expires.
    const live = new Map<string, ToastRecord>()
    const changed: ToastRecord[] = []
    for (const { id, title, description, type, transitionStatus } of toasts) {
      if (transitionStatus === 'ending' || type === 'loading' || typeof title !== 'string') continue
      const tone = (type === 'error' ? 'danger' : type ?? 'info') as ToastRecord['tone']
      const old = seen.current.get(id)
      const record = { id, title, time: Date.now(), description: typeof description === 'string' ? description : undefined, tone }
      live.set(id, record)
      if (!old || old.title !== title || old.description !== description || old.tone !== tone) changed.push(record)
    }
    seen.current = live
    setRecords(previous => {
      if (!changed.length) return previous.length > count ? previous.slice(0, count) : previous
      const updated = new Set(changed.map(item => item.id))
      return [...changed, ...previous.filter(item => !updated.has(item.id))].slice(0, count)
    })
  }, [toasts, count])
  return count ? records : empty
}
