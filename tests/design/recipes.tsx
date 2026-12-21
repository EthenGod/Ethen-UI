import { useEffect, useRef, useState } from 'react'
import { Button, Field, Input, Panel, SettingRow } from '../../src/index.js'
import { AppShell, DataListPage, DetailDrawer, SettingsPage } from '../../src/recipes/index.js'

const rows = [{ id: 'coast', title: '小巴哈马浅滩', kind: 'photo' }, { id: 'proof', title: 'CoastalSurvey_2026_FinalContactSheet_OriginalResolution', kind: 'proof' }]
const params = new URLSearchParams(location.search)
if (params.has('long-list')) {
  for (let i = 0; i < 600; i++) rows.push({ id: 'frame-' + i, title: '沿海影像 ' + i + (i % 2 ? ' 精选' : ''), kind: 'photo' })
}
const links = [{ id: 'list', label: '影像资料' }, { id: 'settings', label: '项目设置' }, ...Array.from({ length: 7 }, (_, i) => ({ id: 'album-' + i, label: '相册 ' + (i + 1) }))]
export function Recipes({ initial }: { initial: string }) {
  const [page, navigate] = useState(initial)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const [selected, select] = useState<typeof rows[number] | null>(null)
  const [state, setState] = useState('ready')
  const [saved, setSaved] = useState('潮汐')
  const [draft, setDraft] = useState(saved)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return <AppShell brand="潮汐档案" items={links} activeItem={page} onNavigate={navigate} header={<strong>影像工作室</strong>}>
    {page === 'settings' ? <SettingsPage title="项目设置" dirty={saved !== draft} pending={pending} saveError={error}
      saveLabel={params.has('long-save') ? '保存项目设置并同步到共享影集' : undefined}
      onReset={() => { setDraft(saved); setError('') }} onSave={() => {
        setPending(true)
        timer.current = setTimeout(() => { setPending(false); setError(draft.trim() ? '' : '请填写名称'); if (draft.trim()) setSaved(draft) }, 500)
      }}>
      <Panel title="基本资料"><SettingRow title="项目名称" description="用于封面与归档。">
        {({ labelId, descriptionId }) => <Input aria-labelledby={labelId} aria-describedby={descriptionId} value={draft} onChange={e => setDraft(e.target.value)} />}
      </SettingRow><Field label="只读编号" defaultValue="ET-26" isReadOnly /></Panel>
    </SettingsPage> : <DataListPage title="影像资料" description="检索与查看归档。" items={state === 'empty' ? [] : rows}
      getKey={row => row.id} getSearchText={row => row.title} renderItem={row => <span>{row.title}</span>} search={search} onSearchChange={setSearch}
      selectedKey={selected?.id} onSelect={select} loading={state === 'loading'} refreshing={state === 'refreshing'} error={state === 'error' ? '暂时无法读取归档' : undefined}
      onRetry={() => setState('ready')} filter={{ label: '资料类型', value: kind, onChange: setKind, getValue: row => row.kind,
        options: [{ id: 'all', label: '全部' },{ id:'photo', label:'摄影' },{ id:'proof', label:'校样' }] }}
      actions={<select aria-label="测试列表状态" value={state} onChange={e => setState(e.target.value)}>
        <option value="ready">已载入</option><option value="refreshing">更新中</option><option value="empty">无数据</option><option value="loading">加载</option><option value="error">失败</option></select>} />}
    <DetailDrawer open={Boolean(selected)} onOpenChange={open => { if (!open) select(null) }} title="资料详情" description={selected?.title}
      footer={<Button onPress={() => select(null)}>完成</Button>}><p>{selected?.title}</p></DetailDrawer>
  </AppShell>
}
