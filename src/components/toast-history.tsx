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
  const oldest = records.at(-1)
  useEffect(() => {
    if (!oldest || !age) return
    let timer: ReturnType<typeof setTimeout>
    const prune = () => {
      clearTimeout(timer)
      const cutoff = Date.now() - age
      // Appending new records leaves this deadline intact. A long timeout
      // may need several trips through the platform's signed 32-bit limit.
      if (oldest.time > cutoff) timer = setTimeout(prune, Math.min(2_147_483_647, oldest.time - cutoff))
      else setRecords(items => items.filter(item => item.time > cutoff))
    }
    prune()
    document.addEventListener('visibilitychange', prune)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', prune)
    }
  }, [oldest, age])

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
    let time: number | undefined
    for (const { id, title, description, type, transitionStatus } of toasts) {
      if (transitionStatus === 'ending' || type === 'loading' || typeof title !== 'string') continue
      const tone = (type === 'error' ? 'danger' : type ?? 'info') as ToastRecord['tone']
      const old = seen.current.get(id)
      const text = typeof description === 'string' ? description : undefined
      if (old && old.title === title && old.description === text && old.tone === tone) {
        live.set(id, old)
        continue
      }
      time ??= Date.now()
      const record = { id, title, time, description: text, tone }
      live.set(id, record)
      changed.push(record)
    }
    seen.current = live
    setRecords(previous => {
      if (!changed.length) return previous.length > count ? previous.slice(0, count) : previous
      if (changed.length >= count || !previous.length) return changed.slice(0, count)
      const updated = new Set(changed.map(item => item.id))
      const next = [...changed]
      for (const item of previous) {
        if (!updated.has(item.id)) next.push(item)
        if (next.length === count) break
      }
      return next
    })
  }, [toasts, count])
  return count ? records : empty
}
