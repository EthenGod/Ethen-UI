import { useState } from 'react'
import { Ellipsis, Star, Pin, PinOff, StarOff, Image as Photo } from 'lucide-react'
import { ShellButton } from '../shell/skin.js'
import { ActionMenu, ContextMenu } from '../../src/collections/menu.js'
import { DataTable, type DataColumn } from '../../src/collections/table.js'
import { Calendar, DatePicker } from '../../src/collections/dates.js'
import coast from '../samples/little-bahama-bank.jpg'
import './collections.css'

export function MenuPreview() {
  const [favorite, setFavorite] = useState(false)
  const [pinned, setPinned] = useState(false)
  const actions = {
    items: [
      { id: 'star', label: favorite ? '取消收藏' : '收藏照片', icon: favorite ? <StarOff size={16} /> : <Star size={16} /> },
      { id: 'pin', label: pinned ? '取消置顶' : '置顶照片', icon: pinned ? <PinOff size={16} /> : <Pin size={16} /> },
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
      <ActionMenu {...actions} label="更多照片操作"
        trigger={<ShellButton isIconOnly aria-label="更多照片操作"><Ellipsis size={18} aria-hidden="true" /></ShellButton>} />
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
  { id: 'name', label: '影集', render: row => row.name, compare: (a, b) => a.name.localeCompare(b.name, 'zh-CN') },
  { id: 'count', label: '张数', render: row => row.count, align: 'end', compare: (a, b) => a.count - b.count },
]

export function TablePreview() {
  return <DataTable label="影集列表" rows={albums} columns={columns} getRowKey={row => row.id}
    getRowLabel={row => row.name} selectOnRowClick defaultSelectedKeys={['shore']} />
}

export function DatesPreview({ enlarged }: { enlarged?: boolean }) {
  const [date, setDate] = useState<string | null>('2026-12-18')
  return <div className="eu-example-dates">
    {!enlarged && <div aria-hidden="true" className="eu-example-tearoff">
      <span>{date ? Number(date.slice(5, 7)) + ' 月' : '月'}</span>
      <strong key={date}>{date?.slice(-2) ?? '—'}</strong>
    </div>}
    <DatePicker label="展览日期" value={date} onChange={setDate} name="opening" />
    {enlarged && <Calendar label="展览月历" value={date} onChange={setDate} />}
  </div>
}
