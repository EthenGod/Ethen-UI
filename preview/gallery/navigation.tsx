import { useRef, useState } from 'react'
import { ChevronRight, Mountain, Waves } from 'lucide-react'
import { Breadcrumb, Kbd, Pagination } from '../../src/navigation/index.js'
import { useTheme } from '../../src/theme.js'
import './navigation.css'

const shelves = [
  { title: '山野', Icon: Mountain, files: ['雪线', '林间', '风口', '薄雾', '云海'] },
  { title: '海岸', Icon: Waves, files: ['潮汐', '灯塔', '落日', '沙丘', '岛屿'] },
]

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
  function turn(next: number) {
    setAction('turn')
    setLeaving(reducedMotion ? undefined : page)
    setPage(next)
  }
  function photo(index: number) {
    return <><strong>{shelf?.files[index - 1]}</strong>第 {index} / {shelf?.files.length} 张</>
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
    {shelf ? <div className="eu-show-album">
      <div className="eu-show-frame">
        <div role="status" aria-atomic="true">
          <div key={page} className="eu-show-photo">{photo(page)}</div>
        </div>
        {typeof leaving === 'number' && !reducedMotion &&
          <div key={leaving} className="eu-show-photo" aria-hidden="true" onAnimationEnd={() => setLeaving(undefined)}>
            {photo(leaving)}
          </div>}
      </div>
      <Pagination page={page} pageCount={shelf.files.length} onPageChange={turn} />
    </div> : <div className="eu-show-shelves">{shelves.map(item =>
      <button type="button" key={item.title} onClick={() => open(item)}>
        <item.Icon size={18} aria-hidden="true" />{item.title}
        <span aria-hidden="true">{item.files.length} 张</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>)}</div>}
    <small><span><Kbd>Tab</Kbd>移动焦点</span><span><Kbd>Enter</Kbd>确认</span></small>
  </div>
}
