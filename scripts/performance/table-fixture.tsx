import { useLayoutEffect, useRef, useState } from 'react'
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
const otherPages = Array.from({ length: Number(params.get('offPage')) }, (_, i) => 'remote-' + i)
const stats = {
  keptOffPage: 0,
  renders: 0, comparisons: 0, changes: 0, draft: '',
  durations: [] as number[], selectionDurations: [] as number[],
}
const refresh = params.get('refresh')
const outerTheme = params.get('outerTheme') === 'true'
const makeColumns = (): DataColumn<Row>[] => [
  { id: 'name', label: '影集', render: row => { stats.renders++; return row.name } },
  { id: 'count', label: '张数', align: 'end',
    render: row => { stats.renders++; return row.count },
    compare: (a, b) => { stats.comparisons++; return a.count - b.count } },
]
const columns = makeColumns()
function Albums({ draft }: { draft?: string }) {
  const [selected, setSelected] = useState<string[]>(() => draft === undefined ? [] : ['0', ...otherPages])
  const start = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (start.current === null) return
    stats.selectionDurations.push(performance.now() - start.current)
    start.current = null
  }, [selected])
  // Refresh identities as a controlled host might, without changing the
  // displayed contents. Keep the stable-input benchmark as the default.
  const data = refresh === 'rows' ? rows.map(row => ({ ...row })) : rows
  const schema = refresh === 'columns' ? makeColumns() : columns
  const table = <Table label="影集列表" rows={data} columns={schema} defaultSort={{ column: 'count' }}
    getRowKey={key} getRowLabel={label} isRowDisabled={disabled} selectedKeys={selected}
    onSelectionChange={keys => {
      stats.changes++
      if (otherPages.length) stats.keptOffPage = keys.length === otherPages.length &&
        keys.every((key, i) => key === otherPages[i]) ? keys.length : -1
      stats.draft = draft ?? ''
      start.current = performance.now()
      setSelected(keys)
    }} />
  return outerTheme ? table : <Frame mode="dark">{table}</Frame>
}
// Editing the host should preserve the table, including its current
// selection. A click after timing must see the latest draft.
function Editor() {
  const [draft, setDraft] = useState('')
  const start = useRef(0)
  useLayoutEffect(() => {
    if (draft) stats.durations.push(performance.now() - start.current)
  }, [draft])
  return <>
    <input aria-label="草稿" value={draft} onChange={event => {
      start.current = performance.now()
      setDraft(event.currentTarget.value)
    }} />
    <Albums draft={draft} />
  </>
}

Object.assign(window, { stats })
const app = params.get('edit') === 'true' ? <Editor /> : <Albums />
createRoot(document.getElementById('root')!).render(outerTheme ? <Frame mode="dark">{app}</Frame> : app)
