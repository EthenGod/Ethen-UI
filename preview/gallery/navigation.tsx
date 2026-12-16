import { useRef, useState } from 'react'
import { ChevronRight, Mountain, Waves } from 'lucide-react'
import { Breadcrumb, Kbd, Pagination } from '../../src/navigation/index.js'
import './navigation.css'

const shelves = [
  { title: '山野', Icon: Mountain, files: ['雪线', '林间', '风口', '薄雾', '云海'] },
  { title: '海岸', Icon: Waves, files: ['潮汐', '灯塔', '落日', '沙丘', '岛屿'] },
]

export function NavigationPreview() {
  const [shelf, setShelf] = useState<typeof shelves[number] | null>(shelves[0])
  const [page, setPage] = useState(2)
  const [action, setAction] = useState<'enter' | 'return' | 'next' | 'previous'>()
  const path = useRef<HTMLElement>(null)
  function open(next: typeof shelf) {
    setAction(next ? 'enter' : 'return')
    setShelf(next)
    setPage(1)
    path.current?.focus({ preventScroll: true })
  }
  function turn(next: number) {
    setAction(next > page ? 'next' : 'previous')
    setPage(next)
  }
  return <div className="eu-show-navigation" data-browse={action}>
    <Breadcrumb ref={path} tabIndex={-1} ancestors={shelf ? [{ label: '影集', onPress: () => open(null) }] : []}
      current={shelf?.title ?? '影集'} />
    {shelf ? <div className="eu-show-album">
      <div role="status" aria-atomic="true">
        <div key={page} className="eu-show-photo">
          <strong>{shelf.files[page - 1]}</strong>第 {page} / {shelf.files.length} 张
        </div>
      </div>
      <Pagination page={page} pageCount={shelf.files.length} onPageChange={turn} />
    </div> : <div className="eu-show-shelves">{shelves.map(item =>
      <button type="button" key={item.title} onClick={() => open(item)}>
        <item.Icon size={18} aria-hidden="true" />{item.title}
        <span aria-hidden="true">{item.files.length} 张</span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>)}</div>}
    <small><Kbd>Tab</Kbd> 移动焦点 <Kbd>Enter</Kbd> 确认</small>
  </div>
}
