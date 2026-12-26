import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Theme, ActionMenu, Button, ContextMenu } from '@ethengod/ui'
import { GlassTheme, GlassActionMenu, GlassButton, GlassContextMenu } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const Frame = glass ? GlassTheme : Theme
const Trigger = glass ? GlassButton : Button
const Menu = glass ? GlassActionMenu : ActionMenu
const Context = glass ? GlassContextMenu : ContextMenu
const commands = Array.from({ length: Number(params.get('count')) }, (_, i) => ({
  id: 'cmd' + i, label: '操作 ' + i, isDisabled: i % 9 === 3, destructive: i % 8 === 7,
}))
const stats = { actions: [] as [number, string][], open: [] as [number, boolean][] }
type Refresh = { revision: number; mode: 'stable' | 'copy' | 'edited' }

function Host({ revision, mode }: Refresh) {
  const items = mode === 'stable' ? commands : commands.map((item, i) =>
    mode === 'edited' && i === 1 ? { ...item, label: '新操作 ' + revision } : { ...item })
  const actions = { label: '编辑照片', items, onAction: (id: string) => stats.actions.push([revision, id]) }
  return <Frame mode="dark"><div style={{ padding: 32 }}>
    <output>{revision}</output>
    {params.get('type') === 'context' ? <Context {...actions}>照片</Context> :
      <Menu {...actions} trigger={<Trigger>下拉操作</Trigger>} onOpenChange={open => stats.open.push([revision, open])} />}
  </div></Frame>
}

const root = createRoot(document.getElementById('root')!)
let revision = 0
async function refresh(mode: Refresh['mode'], steps: number) {
  // Read the actual command on the next frame. An early parent commit
  // alone cannot show that the collection received every update.
  const shown: (string | null)[] = []
  for (let i = 0; i < steps; i++) {
    flushSync(() => root.render(<Host revision={++revision} mode={mode} />))
    await new Promise(requestAnimationFrame)
    const item = document.querySelectorAll('[role=menuitem]')[1]
    shown.push(item === document.activeElement ? item.textContent : null)
  }
  return { revision, shown }
}

Object.assign(window, { stats, refresh })
root.render(<Host revision={0} mode="stable" />)
