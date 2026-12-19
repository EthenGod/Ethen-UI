/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

// Only the encoded geometry is shared. A surface's SVG, sampled backdrop,
// pressure and live bounds never leave that instance. A weak document key
// also avoids pinning a detached iframe with the bounded idle LRU.
const pools = new WeakMap()
const maxIdleMaps = 24
const maxIdleBytes = 512 * 1024

export function normalMapsFor(document) {
  const existing = pools.get(document)
  if (existing) return existing
  const live = new Map(), idle = new Map()
  let idleBytes = 0
  function take(key) {
    const entry = idle.get(key)
    if (!entry) return
    idle.delete(key)
    idleBytes -= entry.bytes
    return entry
  }
  function acquire(key, render) {
    let entry = live.get(key) ?? take(key)
    if (!entry) {
      const images = render()
      const bytes = images.reduce((sum, image) => sum + image.length * 2, 0)
      entry = { key, users: 0, images, bytes }
    }
    live.set(key, entry)
    entry.users++
    return entry
  }
  function release(rec) {
    const entry = rec.normals
    if (!entry) return
    rec.normals = null
    if (--entry.users !== 0) return
    live.delete(entry.key)
    if (entry.bytes > maxIdleBytes) return
    idle.set(entry.key, entry)
    idleBytes += entry.bytes
    while (idle.size > maxIdleMaps || idleBytes > maxIdleBytes) take(idle.keys().next().value)
  }
  const pool = { acquire, release }
  pools.set(document, pool)
  return pool
}
