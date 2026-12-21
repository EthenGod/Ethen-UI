import { expect, it } from 'vitest'
import { glassMedia } from '../src/glass/glass-media.js'

it('shares preferences within one document without reading the change listeners', () => {
  let queries = 0
  let highContrast = false
  const reads = new Set<object>()
  function matchMedia(query: string) {
    queries++
    return {
      get matches() {
        reads.add(this)
        return query === '(prefers-contrast:more)' && highContrast
      },
    }
  }
  const first = { defaultView: { matchMedia } } as unknown as Document
  const other = { defaultView: { matchMedia } } as unknown as Document
  const media = glassMedia(first)
  const calls = queries
  expect(glassMedia(first) === media).toBe(true)
  expect(queries).toBe(calls)
  expect(glassMedia(other).contrast.changes === media.contrast.changes).toBe(false)
  reads.clear()
  expect(media.contrast.matches).toBe(false)
  highContrast = true
  expect(media.contrast.matches).toBe(true)
  expect(reads.has(media.contrast.changes)).toBe(false)
})
