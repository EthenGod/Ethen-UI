import { useEffect, useRef, useState, type ElementType } from 'react'
import { Star, Pin, PinOff, StarOff, Image as Photo } from 'lucide-react'
import { ShellButton } from '../shell/skin.js'
import { ActionMenu, ContextMenu } from '../../src/collections/menu.js'
import { DataTable, type DataColumn } from '../../src/collections/table.js'
import { pointerLeftViewport, pointerPressInterrupted, pressRegion } from '../../src/lib/pointer-boundary.js'
import { digitShift } from '../../src/lib/digit-alignment.js'
import { useDateDigits } from '../../src/collections/date-digits.js'
import { Calendar, DatePicker } from '../../src/collections/dates.js'
import coast from '../samples/little-bahama-bank.jpg'
import './collections.css'

export function MenuPreview() {
  const [resting, setResting] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  // The overlay can steal :active on pointerdown. Track physical contact
  // separately from the menu's expanded state without capturing a drag.
  useEffect(() => {
    const button = more.current
    if (!button) return
    const doc = button.ownerDocument
    const win = doc.defaultView
    if (!win) return
    let press: AbortController | undefined
    const release = () => {
      button.removeAttribute('data-held')
      press?.abort()
    }
    const start = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return
      // An open modal menu routes a second press to its underlay. Only
      // mirror physical contact inside this trigger, never a menu command.
      const direct = button.contains(event.target)
      if (!direct && (button.getAttribute('aria-expanded') !== 'true' ||
        event.target.closest('.eu-collection-popup'))) return
      const region = pressRegion(button, event)
      if (!direct && !region.contains()) return
      release()
      press = new AbortController()
      const options = { capture: true, signal: press.signal }
      button.setAttribute('data-held', '')
      doc.addEventListener('scroll', () => {
        region.invalidate()
        if (button.hasAttribute('data-held') && !region.contains()) button.removeAttribute('data-held')
      }, options)
      // A responsive reflow can keep moving after resize. Resume only on
      // a deliberate move back to the button, never from layout alone.
      win.addEventListener('resize', () => {
        region.invalidate()
        button.removeAttribute('data-held')
      }, options)
      doc.addEventListener('pointermove', e => {
        if (e.pointerId !== event.pointerId) return
        // A drag can return from the panel, but a window exit ends the
        // physical press even if the browser never delivers pointerup.
        if (pointerPressInterrupted(e, win)) return release()
        button.toggleAttribute('data-held', !!(e.buttons & 1) && region.contains(e))
      }, options)
      doc.addEventListener('pointerout', e => {
        if (e.pointerId === event.pointerId && pointerLeftViewport(e, win)) release()
      }, options)
      const end = (e: PointerEvent) => { if (e.pointerId === event.pointerId) release() }
      doc.addEventListener('pointerup', end, options)
      doc.addEventListener('pointercancel', end, options)
      win.addEventListener('blur', release, { signal: options.signal })
    }
    doc.addEventListener('pointerdown', start, true)
    return () => { doc.removeEventListener('pointerdown', start, true); release() }
  }, [])
  const [favorite, setFavorite] = useState(false)
  const [pinned, setPinned] = useState(false)
  const actions = {
    items: [
      { id: 'star', label: favorite ? '取消收藏' : '收藏照片', icon: favorite ? <StarOff size={18} /> : <Star size={18} /> },
      { id: 'pin', label: pinned ? '取消置顶' : '置顶照片', icon: pinned ? <PinOff size={18} /> : <Pin size={18} /> },
    ],
    onAction: (key: string) => key === 'star' ? setFavorite(v => !v) : setPinned(v => !v),
  }
  return <div className="eu-example-asset">
    <ContextMenu label="照片操作" {...actions}>
      <img src={coast} alt="浅滩航拍" draggable={false} />
    </ContextMenu>
    <div><Photo size={16} aria-hidden="true" /><span>浅滩</span>
      <span role="status">{favorite && <Star aria-label="已收藏" size={15} fill="currentColor" />}
        {pinned && <Pin aria-label="已置顶" size={15} />}</span>
      <ActionMenu {...actions} label="更多照片操作" onOpenChange={open => setResting(!open)}
        trigger={<ShellButton ref={more} isIconOnly className="eu-photo-more" aria-label="更多照片操作"
          data-resting={resting || undefined}
          onPointerMove={event => {
            // Dismissing the overlay can send hover to a stationary pointer.
            if (resting && event.pointerType === 'mouse' && (event.movementX || event.movementY)) setResting(false)
          }}>
          <span className="eu-photo-more-face" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              {[-1, 0, 1].map(i => <g key={i}><rect x="8.5" y="8.5" width="3" height="3" rx="1.5" /></g>)}
            </svg>
          </span>
        </ShellButton>} />
    </div>
  </div>
}

const albums = [
  { id: 'ridge', name: '山野', count: 18 },
  { id: 'shore', name: '海岸', count: 7 },
  { id: 'city', name: '街景', count: 32 },
  { id: 'lake', name: '湖畔', count: 12 },
]
const columns: DataColumn<typeof albums[number]>[] = [
  { id: 'name', label: '影集', maxWidth: '18em', render: row => row.name, compare: (a, b) => a.name.localeCompare(b.name, 'zh-CN') },
  { id: 'count', label: '张数', maxWidth: '10ch', render: row => row.count, isQuantity: true, compare: (a, b) => a.count - b.count },
]

export function TablePreview() {
  return <DataTable label="影集列表" defaultSort={{ column: 'name' }} rows={albums} columns={columns} getRowKey={row => row.id}
    getRowLabel={row => row.name} selectOnRowClick defaultSelectedKeys={['shore']} />
}

// Keep the original and both fading layers on the same baseline.
function TearoffDigits({ value }: { value: string }) {
  const ink = useDateDigits(value, 'tabular')
  return <span className="eu-tearoff-digits" data-short={value.length < 2 || undefined}
    style={{ translate: digitShift(value, 'tabular') + 'em' }}>
    <span>{value}</span>
    <span className="eu-date-ink" ref={ink} aria-hidden="true" />
  </span>
}

export function DatesPreview({ enlarged, Tearoff = 'div' }: { enlarged?: boolean; Tearoff?: ElementType }) {
  const [date, setDate] = useState<string | null>(() => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  })
  const demo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // WebKit can retarget only the synthesized mouse events, after both
    // pointer events landed on empty stage padding. Keep ordinary scrolling.
    const stage = demo.current?.closest('.eu-show-stage')
    if (!(stage instanceof HTMLElement)) return
    function stopAdjustedTap(event: TouchEvent) {
      if (!event.cancelable || event.touches.length || event.changedTouches.length !== 1) return
      if (event.target instanceof Element && event.target.matches('.eu-show-stage,.eu-lg-content,.eu-example-dates')) {
        event.preventDefault()
      }
    }
    stage.addEventListener('touchend', stopAdjustedTap, { passive: false })
    return () => stage.removeEventListener('touchend', stopAdjustedTap)
  }, [])
  const month = date ? String(Number(date.slice(5, 7))) : ''
  return <div ref={demo} className="eu-example-dates">
    {!enlarged && <Tearoff aria-hidden="true" className="eu-example-tearoff">
      <span><TearoffDigits value={month} />月</span>
      <strong><TearoffDigits value={date?.slice(-2) ?? '—'} /></strong>
    </Tearoff>}
    <DatePicker label="展览日期" value={date} onChange={setDate} name="opening" />
    {enlarged && <Calendar label="展览月历" value={date} onChange={setDate} />}
  </div>
}
