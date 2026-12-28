import { twMerge } from '../vendor/classes/index.js'

function collect(values: unknown[]) {
  let result = ''
  for (const value of values) {
    if (!value) continue
    if (typeof value === 'object' && !Array.isArray(value)) {
      const flags = value as Record<string, unknown>
      for (const key in flags) if (flags[key]) result += (result && ' ') + key
      continue
    }
    const token = Array.isArray(value) ? collect(value)
      : typeof value === 'string' || typeof value === 'number' ? String(value) : ''
    if (token) result += (result && ' ') + token
  }
  return result
}

export function cn(...values: unknown[]) {
  const classes = collect(values)
  // A single class cannot conflict. Most controls only have their base class
  // and need not initialize the Tailwind lookup tables on first render.
  return /\s/.test(classes) ? twMerge(classes) : classes
}
