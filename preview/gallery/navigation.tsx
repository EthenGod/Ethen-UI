import { digitShift } from '../../src/lib/digit-alignment.js'
import { useWheelStep } from '../../src/lib/wheel-step.js'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, Mountain, Waves } from '../../src/vendor/icons/index.js'
import { Breadcrumb, Kbd, Pagination } from '../../src/navigation/index.js'
import { useStaticMotion } from '../../src/lib/theme-motion.js'
import { ShellButton, ShellField, ShellTooltip } from '../shell/skin.js'
import './navigation.css'

const shelves = [
  { title: '山野', Icon: Mountain, files: ['雪线', '林间', '风口', '薄雾', '云海'] },
  { title: '海岸', Icon: Waves, files: ['潮汐', '灯塔'] },
]

// Wheel paging belongs to the gallery. Ordinary pagination never captures
// wheel input, and a page boundary must still scroll its containing document.
function useAlbumWheel(page: number, count: number, turn: (page: number) => void) {
  return useWheelStep<HTMLDivElement>((sign, event) => {
    if (!(event.target instanceof Element) || !event.target.closest('.eu-pages, .eu-show-jump')) return null
    const next = page + sign
    return next < 1 || next > count ? null : () => turn(next)
  })
}

function PageJump({ glass, page, count, onTurn }: { glass: boolean; page: number; count: number; onTurn: (page: number) => void }) {
  const [editing, setEditing] = useState(false)
  const draft = useRef(String(page))
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const restore = useRef(false)
  function close() {
    restore.current = true
    setEditing(false)
  }
  useLayoutEffect(() => {
    draft.current = String(page)
    if (editing) {
      input.current?.focus({ preventScroll: true })
      input.current?.select()
    } else if (restore.current) {
      restore.current = false
      trigger.current?.focus({ preventScroll: true })
    }
  }, [editing, page])

  return <form className="eu-show-count" aria-label="跳转页码" noValidate
    onBlur={event => { if (editing && !event.currentTarget.contains(event.relatedTarget)) setEditing(false) }}
    onInput={() => {
      const field = input.current
      if (!field) return
      // Allow clearing the field to replace the number. Reject partial parses.
      if (!field.value || /^-?\d+$/.test(field.value)) draft.current = field.value
      else field.value = draft.current
    }}
    onKeyDown={event => {
      if (editing && event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }}
    onSubmit={event => {
      event.preventDefault()
      const next = draft.current ? Math.max(1, Math.min(count, Number(draft.current))) : page
      if (next !== page) onTurn(next)
      close()
    }}>
    {editing ? <ShellField key={page} ref={input} inputMode="numeric" enterKeyHint="go"
      label={`页码，1 至 ${count}`} defaultValue={String(page)} />
      : <ShellTooltip label="输入页码跳转">
        <ShellButton type="button" variant={glass ? 'secondary' : 'ghost'} className="eu-show-jump" ref={trigger}
          aria-label={`跳转页码，当前第 ${page} 页，共 ${count} 页`} onPress={() => setEditing(true)}>
          <b key={page} style={{ left: digitShift(String(page)) + 'em' }}>{page}</b>
        </ShellButton>
      </ShellTooltip>}
    <span aria-hidden="true">/ {count}</span>
  </form>
}

export function NavigationPreview({ glass = false }: { glass?: boolean }) {
  const [shelf, setShelf] = useState<typeof shelves[number] | null>(shelves[0])
  const [page, setPage] = useState(2)
  const reducedMotion = useStaticMotion()
  const [action, setAction] = useState<'enter' | 'return' | 'turn'>()
  const [leaving, setLeaving] = useState<string | number>()
  const path = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!reducedMotion) return
    setAction(undefined)
    setLeaving(undefined)
  }, [reducedMotion])
  function open(next: typeof shelf) {
    setAction(reducedMotion ? undefined : next ? 'enter' : 'return')
    setLeaving(!next && !reducedMotion ? shelf?.title : undefined)
    setShelf(next)
    setPage(1)
    path.current?.focus({ preventScroll: true })
  }
  const turn = useCallback((next: number) => {
    setAction(reducedMotion ? undefined : 'turn')
    setLeaving(reducedMotion ? undefined : page)
    setPage(next)
  }, [page, reducedMotion])
  const album = useAlbumWheel(page, shelf?.files.length ?? 0, turn)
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
    {shelf ? <div key="album" ref={album} className="eu-show-album">
      <div className="eu-show-frame">
        <div role="status" aria-atomic="true">
          <div key={page} className="eu-show-photo">{photo(page)}</div>
        </div>
        {typeof leaving === 'number' && !reducedMotion &&
          <div key={leaving} className="eu-show-photo" aria-hidden="true" onAnimationEnd={() => setLeaving(undefined)}>
            {photo(leaving)}
          </div>}
        <PageJump glass={glass} page={page} count={shelf.files.length} onTurn={turn} />
      </div>
      <Pagination page={page} pageCount={shelf.files.length} onPageChange={turn} />
    </div> : <div key="shelves" className="eu-show-shelves">{shelves.map(item => {
      const label = <>
        <item.Icon size={18} aria-hidden="true" />{item.title}
        <span aria-hidden="true">{item.files.length} 张</span>
        <ChevronRight size={16} aria-hidden="true" />
      </>
      return glass
        ? <ShellButton key={item.title} type="button" variant="secondary" onPress={() => open(item)}>{label}</ShellButton>
        : <button key={item.title} type="button" onClick={() => open(item)}>{label}</button>
    })}</div>}
    <small><span><Kbd>Tab</Kbd>移动焦点</span><span><Kbd>Enter</Kbd>确认</span></small>
  </div>
}
