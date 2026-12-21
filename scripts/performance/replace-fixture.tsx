import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme, DataTable, DatePicker, ActionMenu, Button } from '@ethengod/ui'
import { GlassTheme, GlassDataTable, GlassDatePicker, GlassActionMenu, GlassButton } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const kind = params.get('kind')
const Frame = glass ? GlassTheme : Theme
const Table = glass ? GlassDataTable : DataTable
const Picker = glass ? GlassDatePicker : DatePicker
const Menu = glass ? GlassActionMenu : ActionMenu
const Trigger = glass ? GlassButton : Button
const key = (row: string) => row
const columns = [{ id: 'name', label: '影集', render: key }]

function Host() {
  const [page, setPage] = useState(0)
  const [selection, setSelection] = useState<string[]>([])
  const rows = Array.from({ length: 40 }, (_, i) => page + '-' + i)
  return <Frame mode="dark">
    <button id="next" onClick={() => { setPage(n => n + 1); setSelection([]) }}>换页</button>
    <output>{page}</output>
    {kind === 'field' ? <Picker key={page} label="日期" defaultValue="2026-12-18" /> :
      kind === 'button' ? <Trigger key={page}>操作</Trigger> :
      kind === 'menu' ? <Menu key={page} trigger={<Trigger>操作</Trigger>} label="操作"
        items={[{ id: 'pin', label: '置顶' }]} onAction={() => {}} /> :
      <Table key={kind === 'table' ? page : 'keep'} label="影集" rows={rows} columns={columns}
        getRowKey={key} getRowLabel={key} selectedKeys={selection} onSelectionChange={setSelection} />}
  </Frame>
}

createRoot(document.getElementById('root')!).render(<Host />)
