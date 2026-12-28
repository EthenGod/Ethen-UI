import { Star, Pin } from '../../src/icons/index.js'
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
const icons = params.get('icons') === 'true'
// Only the focused item's version changes in the DOM. The surrounding
// icons get new React nodes with identical props, as in a host render.
const icon = (i: number, revision: number) => {
  const Icon = i % 2 ? Pin : Star
  return <Icon size={18} data-version={i === 1 ? revision : undefined} />
}
const commands = Array.from({ length: Number(params.get('count')) }, (_, i) => ({
  id: 'cmd' + i, label: '操作 ' + i, isDisabled: i % 9 === 3, destructive: i % 8 === 7,
  icon: icons ? icon(i, 0) : undefined,
}))
const stats = { actions: [] as [number, string][], open: [] as [number, boolean][] }
type Refresh = { revision: number; mode: 'stable' | 'copy' | 'edited' }

function Host({ revision, mode }: Refresh) {
  const items = mode === 'stable' ? commands : commands.map((item, i) => ({
    ...item, icon: icons ? icon(i, revision) : undefined,
    label: mode === 'edited' && i === 1 ? '新操作 ' + revision : item.label,
  }))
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
  let flushMs = 0
  for (let i = 0; i < steps; i++) {
    const start = performance.now()
    flushSync(() => root.render(<Host revision={++revision} mode={mode} />))
    flushMs += performance.now() - start
    await new Promise(requestAnimationFrame)
    const item = document.querySelectorAll('[role=menuitem]')[1]
    if (icons && item && item.querySelector('svg')?.getAttribute('data-version') !== String(mode === 'stable' ? 0 : revision)) {
      throw new Error('Stale command icon')
    }
    shown.push(item === document.activeElement ? item.textContent : null)
  }
  return { revision, shown, flushMs }
}

Object.assign(window, { stats, refresh })
root.render(<Host revision={0} mode="stable" />)
