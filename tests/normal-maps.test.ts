import { expect, it, vi } from 'vitest'
import { peakRefraction } from '../src/glass/glass-raster.js'
import { normalMapsFor } from '../src/glass/normal-maps.js'

it('samples the curved profile once even when independent roots request it', () => {
  const sample = vi.spyOn(Math, 'asin')
  try {
    const peak = peakRefraction()
    expect(peak).toBeGreaterThan(0)
    expect(sample).toHaveBeenCalledTimes(513)
    expect(peakRefraction()).toBe(peak)
    expect(sample).toHaveBeenCalledTimes(513)
  } finally {
    sample.mockRestore()
  }
})

it('shares geometry across theme roots, never across documents, and counts every live user', () => {
  const a = normalMapsFor(document)
  const b = normalMapsFor(document)
  const other = normalMapsFor(document.implementation.createHTMLDocument())
  const render = vi.fn(() => ['bytes'])
  const one = { normals: a.acquire('one', render) }
  const two = { normals: b.acquire('one', render) }
  expect(one.normals).toBe(two.normals)
  expect(other.acquire('one', render)).not.toBe(one.normals)
  a.release(one)
  a.release(one)
  expect(two.normals.users).toBe(1)
  b.release(two)
  expect(a.acquire('one', render).users).toBe(1)
  expect(render).toHaveBeenCalledTimes(2)
})

it('bounds idle geometry by count and encoded bytes while preserving recently used entries', () => {
  const pool = normalMapsFor(document.implementation.createHTMLDocument())
  const render = vi.fn(() => ['pixels'])
  function visit(key: string, create: () => string[] = render) {
    pool.release({ normals: pool.acquire(key, create) })
  }
  for (let i = 0; i < 24; i++) visit(String(i))
  visit('0')
  visit('24')
  visit('0')
  expect(render).toHaveBeenCalledTimes(25)
  visit('1')
  expect(render).toHaveBeenCalledTimes(26)
  const huge = vi.fn(() => ['x'.repeat(262145)])
  visit('large', huge)
  visit('large', huge)
  expect(huge).toHaveBeenCalledTimes(2)
  visit('full', () => ['x'.repeat(262144)])
  visit('0')
  expect(render).toHaveBeenCalledTimes(27)
})
