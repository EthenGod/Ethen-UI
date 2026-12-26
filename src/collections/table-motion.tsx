import { Component, createRef, type ReactNode } from 'react'
import { staticMotionQuery } from '../lib/media.js'

interface RowPath {
  row: HTMLTableRowElement
  top: number
  height: number
  delta: number
  opacity: number
  distant: boolean
  frames: Keyframe[]
}

// Plan once, without frame callbacks or layout reads. Give fixed rows and
// checked records priority at crossings. Fade rows only at crossings.
function planRowPaths(paths: RowPath[]) {
  const rank = (path: RowPath) => !path.delta && path.opacity === 1 ? 3 :
    path.opacity * (path.row.hasAttribute('data-selected') ? 2 : 1)
  // Retain the ink already in flight. Distant replacements yield to those
  // paths, even if the incoming row is checked or the old one is fading.
  paths.sort((a, b) => Number(a.distant) - Number(b.distant) ||
    rank(b) - rank(a) || Math.abs(b.delta) - Math.abs(a.delta))
  for (let frame = 0; frame <= 36; frame++) {
    const t = frame / 36
    const occupied: { center: number; height: number }[] = []
    for (const path of paths) {
      const { top, height, delta, opacity } = path
      if (!delta && opacity === 1) {
        occupied.push({ center: top + height / 2, height })
        continue
      }
      // Start every row together. Long paths lead into the crossing, then
      // both speed and acceleration go to zero at the destination.
      const lead = Math.min(1, Math.abs(delta) / (3 * height))
      const offset = delta * (1 - t) ** 3 * (1 + (3 - lead) * t)
      const center = top + height / 2 + offset
      let alpha = 1 - (1 - opacity) * (1 - t) ** 4
      for (const other of occupied) {
        const distance = Math.abs(center - other.center) / ((height + other.height) / 2)
        const gap = Math.min(1, Math.max(0, (distance - .5) / .45))
        alpha = Math.min(alpha, gap * gap * (3 - 2 * gap))
      }
      // Nearby rows resume their exact painted state. New distant rows
      // also need crossing protection on the very first frame.
      if (frame === 0 && !path.distant) alpha = opacity
      occupied.push({ center, height })
      path.frames.push({ transform: 'translateY(' + offset + 'px)', opacity: alpha })
    }
  }
}

type Props<Layout> = {
  children: ReactNode
  column?: string
  direction?: string
  reduced: boolean
  layout: Layout
  sameLayout: (a: Layout, b: Layout) => boolean
  selectedCount: number
}

type Order = Map<HTMLTableRowElement, { top: number; opacity: number }>

type Snapshot = Order | HTMLTableRowElement[]

// Bulk checkbox changes can launch a background transition for every record.
// Keep two viewports of overscan for scrolling. Measure the whole row, since
// the checkbox can disappear while the rest of a wide row is still visible.
function distantRows(body: HTMLTableSectionElement, height: number) {
  const rows: HTMLTableRowElement[] = []
  for (const row of body.rows) {
    const { top, bottom } = row.getBoundingClientRect()
    if (bottom < -2 * height || top > 3 * height) rows.push(row)
  }
  return rows.length ? rows : null
}

// Client rects include CSS zoom and ancestor scales. Row transforms use the
// table's own CSS pixels. Keep fractional heights when converting between
// them: offsetHeight rounds, and offsetParent can change mid-move.
function rowSpace(body: HTMLTableSectionElement) {
  const bounds = body.getBoundingClientRect()
  const height = parseFloat(body.ownerDocument.defaultView!.getComputedStyle(body).height)
  const scale = bounds.height > 0 && height > 0 ? bounds.height / height : 1
  return { origin: bounds.top, scale }
}

// Sort paths use the same tbody origin before and after React moves nodes.
// A reflow, a wrapped label or a running sort can invalidate cached offsets.
export class TableBody<Layout extends { data: readonly { rowKey: string }[] }>
  extends Component<Props<Layout>, {}, Snapshot | null> {
  private body = createRef<HTMLTableSectionElement>()
  private clearBulk?: () => void
  private moves = new Map<HTMLTableRowElement, Animation>()

  private stop() {
    for (const move of this.moves.values()) move.cancel()
    this.moves.clear()
  }
  componentWillUnmount() {
    this.clearBulk?.()
    this.stop()
  }

  private settleBulk(rows: HTMLTableRowElement[]) {
    const win = this.body.current!.ownerDocument.defaultView!
    for (const row of rows) row.setAttribute('data-bulk-offscreen', '')
    // Retire the hint after the first paint, or immediately on a new
    // commit. A single frame can run before styles have been resolved.
    const clear = () => {
      win.cancelAnimationFrame(frame)
      for (const row of rows) row.removeAttribute('data-bulk-offscreen')
      this.clearBulk = undefined
    }
    this.clearBulk = clear
    let frame = win.requestAnimationFrame(() => { frame = win.requestAnimationFrame(clear) })
  }

  getSnapshotBeforeUpdate(previous: Props<Layout>) {
    const body = this.body.current!
    const win = body.ownerDocument.defaultView!
    if (this.props.reduced) return null
    // A background update can reorder records under the same sort header.
    // Retarget an active move from its painted position. Leave idle refreshes
    // and changes to selection or cell text out of the measurement path.
    const rows = this.props.layout.data
    const prior = previous.layout.data
    const sorting = this.props.column !== previous.column || this.props.direction !== previous.direction ||
      (this.moves.size > 0 && rows !== prior && rows.some((row, i) => row.rowKey !== prior[i]?.rowKey))
    // Only a large change to a stable set of rows justifies a scan.
    if (!sorting && (this.moves.size || !win.requestAnimationFrame ||
        Math.abs(this.props.selectedCount - previous.selectedCount) < 64 ||
        !this.props.sameLayout(this.props.layout, previous.layout))) return null
    // A host may portal the table into a different window.
    if (win !== window && win.matchMedia?.(staticMotionQuery).matches) return null
    if (!sorting) return distantRows(body, win.innerHeight)
    if (!body.animate) return null
    const before: Order = new Map()
    const { origin, scale } = rowSpace(body)
    for (const row of body.rows) {
      before.set(row, {
        top: (row.getBoundingClientRect().top - origin) / scale,
        opacity: this.moves.has(row) ? Number(win.getComputedStyle(row).opacity) : 1,
      })
    }
    return before
  }

  componentDidUpdate(previous: Props<Layout>, _state: unknown, before?: Snapshot | null) {
    this.clearBulk?.()
    if (previous.children !== this.props.children) {
      for (const [row, animation] of this.moves) {
        if (!row.isConnected) {
          animation.cancel()
          this.moves.delete(row)
        }
      }
    }
    if (this.props.reduced) return this.stop()
    if (!before) return
    if (Array.isArray(before)) return this.settleBulk(before)
    this.stop()
    const body = this.body.current!
    const viewport = body.ownerDocument.defaultView!.innerHeight
    const reach = Math.min(300, viewport)
    const { origin, scale } = rowSpace(body)
    const rows = body.rows
    // Row boxes are monotonic after cancelling the old transforms. Bound the
    // work by the visible rows plus one full travel on either side.
    let start = 0, end = rows.length
    while (start < end) {
      const mid = (start + end) >>> 1
      if (rows[mid].getBoundingClientRect().bottom < -reach) start = mid + 1
      else end = mid
    }
    const paths: RowPath[] = []
    let allDistant = true
    for (let i = start; i < rows.length; i++) {
      const row = rows[i]
      const rect = row.getBoundingClientRect()
      if (rect.top > viewport + reach) break
      if (!rect.height) continue
      const top = (rect.top - origin) / scale
      const source = before.get(row)
      const delta = (source?.top ?? top) - top
      const near = Math.abs(delta) * scale <= reach
      if (near) allDistant = false
      paths.push({ row, top, height: rect.height / scale, delta: near ? delta : Math.sign(delta) * 10,
        distant: !near, opacity: near ? source?.opacity ?? 1 : .5, frames: [] })
    }
    // A nearby path can itself be offscreen. Only use the whole range
    // for sharing one trajectory, never to decide first-frame visibility.
    const first = paths[0]
    if (allDistant && first && paths.every(path => path.delta === first.delta && path.height === first.height)) {
      planRowPaths([first])
      for (const path of paths) path.frames = first.frames
    } else planRowPaths(paths)
    for (const { row, frames } of paths) {
      if (!frames.length) continue
      const move = row.animate(frames, { duration: 305 })
      this.moves.set(row, move)
      move.onfinish = () => { if (this.moves.get(row) === move) this.moves.delete(row) }
    }
  }

  render() { return <tbody ref={this.body}>{this.props.children}</tbody> }
}
