import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme, DataTable, type DataColumn } from '@ethengod/ui'
import { GlassTheme, GlassDataTable } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const Frame = glass ? GlassTheme : Theme
const Table = glass ? GlassDataTable : DataTable
const rows = Array.from({ length: Number(params.get('rows')) }, (_, i) => ({
  id: String(i), name: '影集 ' + i, count: (i * 7919) % 104729,
}))
type Row = typeof rows[number]
const key = (row: Row) => row.id
const label = (row: Row) => row.name
const disabled = (row: Row) => row.id === '2'
const stats = { renders: 0, comparisons: 0, changes: 0 }
const refresh = params.get('refresh')
const makeColumns = (): DataColumn<Row>[] => [
  { id: 'name', label: '影集', render: row => { stats.renders++; return row.name } },
  { id: 'count', label: '张数', align: 'end',
    render: row => { stats.renders++; return row.count },
    compare: (a, b) => { stats.comparisons++; return a.count - b.count } },
]
const columns = makeColumns()
function Albums() {
  const [selected, setSelected] = useState<string[]>([])
  // Refresh identities as a controlled host might, without changing the
  // displayed contents. Keep the stable-input benchmark as the default.
  const data = refresh === 'rows' ? rows.map(row => ({ ...row })) : rows
  const schema = refresh === 'columns' ? makeColumns() : columns
  return <Frame mode="dark">
    <Table label="影集列表" rows={data} columns={schema} defaultSort={{ column: 'count' }}
      getRowKey={key} getRowLabel={label} isRowDisabled={disabled} selectedKeys={selected}
      onSelectionChange={keys => { stats.changes++; setSelected(keys) }} />
  </Frame>
}
Object.assign(window, { stats })
createRoot(document.getElementById('root')!).render(<Albums />)
