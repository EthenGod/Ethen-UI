import { useState } from 'react'

// An owner may reject a change. Never cache a proposed controlled value.
export function useValue<T>(value: T | undefined, initial: T, change?: (next: T) => void) {
  const [draft, setDraft] = useState(initial)
  const actual = value === undefined ? draft : value
  return [actual, (next: T) => {
    if (Object.is(actual, next)) return
    if (value === undefined) setDraft(next)
    change?.(next)
  }] as const
}

export { cn as classes } from '../lib/cn.js'
