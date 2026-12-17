import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronRight, Mountain, Waves, X } from 'lucide-react'
import { Breadcrumb, Kbd, Pagination } from '../../src/navigation/index.js'
import { useTheme } from '../../src/theme.js'
import './navigation.css'

const shelves = [
  { title: '山野', Icon: Mountain, files: ['雪线', '林间', '风口', '薄雾', '云海'] },
  { title: '海岸', Icon: Waves, files: ['潮汐', '灯塔'] },
]

// Wheel paging belongs to the gallery. Ordinary pagination never captures
// wheel input, and a page boundary must still scroll its containing document.
function useAlbumWheel(page: number, count: number, turn: (page: number) => void) {
  const pager = useRef<HTMLElement>(null)
  const gesture = useRef({ distance: 0, last: -Infinity, turned: false, direction: 0, step: 0 })
  useLayoutEffect(() => {
    const node = pager.current
    if (!node) {
      gesture.current.direction = 0
      return
    }
    function wheel(event: WheelEvent) {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      const sign = Math.sign(event.deltaY)
      const next = page + sign
      if (next < 1 || next > count) return
      const now = event.timeStamp
      const state = gesture.current
      const pixels = Math.abs(event.deltaY)
      // A pixel wheel repeats the same full notch from the first event.
      // Two equal samples within a variable trackpad stream are still inertia.
      const fresh = sign !== state.direction || now - state.last > 150
      const discrete = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL
      if (fresh || discrete) {
        state.step = !discrete && pixels >= 40 && Number.isInteger(pixels) ? pixels : 0
      } else if (pixels !== state.step) {
        state.step = 0
      }
      if (fresh || discrete || state.step) {
        state.distance = 0
        state.turned = false
      }
      state.direction = sign
      state.last = now
      event.preventDefault()
      if (state.turned) return
      state.distance += discrete ? 40 : pixels
      if (state.distance < 40) return
      state.turned = true
      turn(next)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [page, count, turn])
  return pager
}

function PageJump({ page, count, onTurn }: { page: number; count: number; onTurn: (page: number) => void }) {
  const [editing, setEditing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const restore = useRef(false)
  function close() {
    restore.current = true
    setEditing(false)
  }
  useLayoutEffect(() => {
    if (editing && input.current) {
      input.current.value = String(page)
      input.current.focus({ preventScroll: true })
      input.current.select()
    } else if (restore.current) {
      restore.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [editing, page])

  return <form className="eu-show-count" aria-label="跳转页码"
    onBlur={event => { if (editing && !event.currentTarget.contains(event.relatedTarget)) setEditing(false) }}
    onKeyDown={event => {
      if (editing && event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }}
    onSubmit={event => {
      event.preventDefault()
      if (!input.current) return
      const next = input.current.valueAsNumber
      if (next !== page) onTurn(next)
      close()
    }}>
    <span aria-hidden="true">第</span>
    {editing ? <label className="eu-show-edit">
      <input ref={input} type="number" inputMode="numeric" enterKeyHint="go" required
        aria-label={`页码，1 至 ${count}`} min={1} max={count} step={1} defaultValue={page} />
    </label>
      : <button type="button" className="eu-show-jump" ref={trigger}
        aria-label={`跳转页码，当前第 ${page} 页，共 ${count} 页`} title="输入页码跳转" onClick={() => setEditing(true)}>
        <b key={page}>{page}</b>
      </button>}
    <span aria-hidden="true">/ {count} 张</span>
    <div className="eu-show-jump-actions" inert={!editing}>
      <button type="submit" aria-label="确认跳转" onMouseDown={event => event.preventDefault()}><Check size={16} /></button>
      <button type="button" aria-label="取消跳转" onMouseDown={event => event.preventDefault()} onClick={close}><X size={16} /></button>
    </div>
  </form>
}

export function NavigationPreview() {
  const [shelf, setShelf] = useState<typeof shelves[number] | null>(shelves[0])
  const [page, setPage] = useState(2)
  const { reducedMotion } = useTheme()
  const [action, setAction] = useState<'enter' | 'return' | 'turn'>()
  const [leaving, setLeaving] = useState<string | number>()
  const path = useRef<HTMLElement>(null)
  function open(next: typeof shelf) {
    setAction(next ? 'enter' : 'return')
    setLeaving(!next && !reducedMotion ? shelf?.title : undefined)
    setShelf(next)
    setPage(1)
    path.current?.focus({ preventScroll: true })
  }
  const turn = useCallback((next: number) => {
    setAction('turn')
    setLeaving(reducedMotion ? undefined : page)
    setPage(next)
  }, [page, reducedMotion])
  const pager = useAlbumWheel(page, shelf?.files.length ?? 0, turn)
  function photo(index: number) {
    return <><strong>{shelf?.files[index - 1]}</strong><span className="eu-suite-sr">第 {index} / {shelf?.files.length} 张</span></>
  }
  return <div className="eu-show-navigation" data-browse={action}>
    <div className="eu-show-path">
      <Breadcrumb ref={path} tabIndex={-1} ancestors={shelf ? [{ label: '影集', onPress: () => open(null) }] : []}
        current={shelf?.title ?? '影集'} />
      {typeof leaving === 'string' && !reducedMotion &&
        <span className="eu-show-tail" aria-hidden="true" onAnimationEnd={() => setLeaving(undefined)}>
          <ChevronRight size={14} /><span>{leaving}</span>
        </span>}
    </div>
    {shelf ? <div key="album" className="eu-show-album">
      <div className="eu-show-frame">
        <div role="status" aria-atomic="true">
          <div key={page} className="eu-show-photo">{photo(page)}</div>
        </div>
        {typeof leaving === 'number' && !reducedMotion &&
          <div key={leaving} className="eu-show-photo" aria-hidden="true" onAnimationEnd={() => setLeaving(undefined)}>
            {photo(leaving)}
          </div>}
        <PageJump page={page} count={shelf.files.length} onTurn={turn} />
      </div>
      <Pagination ref={pager} page={page} pageCount={shelf.files.length} onPageChange={turn} />
    </div> : <div key="shelves" className="eu-show-shelves">{shelves.map(item =>
      <button type="button" key={item.title} onClick={() => open(item)}>
        <item.Icon size={18} aria-hidden="true" />{item.title}
        <span aria-hidden="true">{item.files.length} 张</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>)}</div>}
    <small><span><Kbd>Tab</Kbd>移动焦点</span><span><Kbd>Enter</Kbd>确认</span></small>
  </div>
}
