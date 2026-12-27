'use client'

import { Component, createRef, type ReactNode } from 'react'

interface RowsProps {
  label: string
  reduced: boolean
  children: ReactNode
}

interface Placement { slot: number; screenY: number }

// The list is in document order. Read only the rows inside the visible
// portion, including clipping by a consuming application's scroll container.
function visibleRows(list: HTMLUListElement) {
  const box = list.getBoundingClientRect()
  const rows = new Map<HTMLElement, Placement>()
  const viewport = document.documentElement
  let clipTop = 0, clipBottom = viewport.clientHeight
  if (!box.width || box.bottom <= clipTop || box.top >= clipBottom ||
      box.right <= 0 || box.left >= viewport.clientWidth) return { width: box.width, rows }
  for (let parent = list.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY !== 'visible') {
      const top = parent.getBoundingClientRect().top + parent.clientTop
      clipTop = Math.max(clipTop, top)
      clipBottom = Math.min(clipBottom, top + parent.clientHeight)
    }
  }
  const start = clipTop - box.top, end = clipBottom - box.top
  if (box.bottom > clipTop && end > 0 && clipBottom > clipTop) {
    const elements = list.children
    let low = 0, high = elements.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      const row = elements[middle] as HTMLElement
      if (row.offsetTop + row.offsetHeight <= start) low = middle + 1
      else high = middle
    }
    for (let i = low; i < elements.length; i++) {
      const row = elements[i] as HTMLElement
      const slot = row.offsetTop
      if (slot >= end) break
      rows.set(row, { slot, screenY: row.getBoundingClientRect().top })
    }
  }
  return { width: box.width, rows }
}
type Snapshot = ReturnType<typeof visibleRows> | null

// React's pre-mutation snapshot includes the user's current scroll position.
// The post-commit read includes any scroll anchoring caused by filtering.
export class DataListRows extends Component<RowsProps, Record<string, never>, Snapshot> {
  private list = createRef<HTMLUListElement>()
  private movements = new Map<HTMLElement, Animation>()

  getSnapshotBeforeUpdate(): Snapshot {
    const list = this.list.current
    return this.props.reduced || document.hidden || !list?.animate ? null : visibleRows(list)
  }

  componentDidUpdate(_previous: RowsProps, _state: Readonly<Record<string, never>>, before: Snapshot) {
    if (!before?.rows.size && !this.movements.size) return
    const current = before && this.list.current && visibleRows(this.list.current)
    for (const [row, movement] of this.movements) {
      if (!current?.rows.has(row) || current.width !== before?.width) {
        movement.cancel()
        this.movements.delete(row)
      }
    }
    if (!before || !current || current.width !== before.width) return
    for (const [row, next] of current.rows) {
      const prior = before.rows.get(row)
      if (!prior || prior.slot === next.slot) continue
      const active = this.movements.get(row)
      const interrupted = active?.playState === 'running'
      const offset = interrupted ? new DOMMatrixReadOnly(getComputedStyle(row).transform).m42 : 0
      active?.cancel()
      // An ordinary move settles over a few pixels. A reversal starts at
      // the exact currently painted position, even if its slot moved again.
      const distance = prior.screenY - next.screenY + offset
      const start = interrupted ? distance : Math.max(-12, Math.min(12, distance))
      if (Math.abs(start) < .5) continue
      const animation = row.animate([{ transform: `translateY(${start}px)` }, { transform: 'none' }],
        { duration: 180, easing: 'ease-out' })
      this.movements.set(row, animation)
      animation.onfinish = animation.oncancel = () => { if (this.movements.get(row) === animation) this.movements.delete(row) }
    }
  }

  componentWillUnmount() {
    const list = this.list.current
    if (list) {
      // The outgoing rows still have their wrapped heights when loading begins.
      const results = list.closest<HTMLElement>('.eu-data-results')
      for (let i = 0; i < Math.min(4, list.children.length); i++) {
        results?.style.setProperty(`--eu-loading-row-${i}`, list.children[i].getBoundingClientRect().height + 'px')
      }
    }
    for (const movement of this.movements.values()) movement.cancel()
    this.movements.clear()
  }

  render() {
    return <ul className="eu-data-list" aria-label={this.props.label} ref={this.list}>{this.props.children}</ul>
  }
}
