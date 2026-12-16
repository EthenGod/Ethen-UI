import { useRef, useState } from 'react'
import { Breadcrumb, Kbd, Pagination } from '../../src/navigation/index.js'
import './navigation.css'

const shelves = [
  { title: '山野', files: ['雪线', '林间', '风口', '薄雾', '云海'] },
  { title: '海岸', files: ['潮汐', '灯塔', '落日', '沙丘', '岛屿'] },
]

export function NavigationPreview() {
  const [shelf, setShelf] = useState<typeof shelves[number] | null>(shelves[0])
  const [page, setPage] = useState(2)
  const path = useRef<HTMLElement>(null)
  function open(next: typeof shelf) {
    setShelf(next)
    setPage(1)
    path.current?.focus({ preventScroll: true })
  }
  return <div className="eu-show-navigation">
    <Breadcrumb ref={path} tabIndex={-1} ancestors={shelf ? [{ label: '影集', onPress: () => open(null) }] : []}
      current={shelf?.title ?? '影集'} />
    {shelf ? <>
      <div role="status" aria-atomic="true">
        <strong>{shelf.files[page - 1]}</strong>第 {page} / {shelf.files.length} 张
      </div>
      <Pagination page={page} pageCount={shelf.files.length} onPageChange={setPage} />
    </> : <div>{shelves.map(item =>
      <button type="button" key={item.title} onClick={() => open(item)}>{item.title}</button>)}</div>}
    <small><Kbd>Tab</Kbd> 移动焦点 <Kbd>Enter</Kbd> 确认</small>
  </div>
}
