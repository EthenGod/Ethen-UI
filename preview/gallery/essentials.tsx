import { useState, type ComponentType, type ReactNode } from 'react'
import { CircleCheck, CircleGauge, FileText, Folder, Heart, History, Layers, LockKeyhole, MoveDiagonal2, MoveHorizontal, MoveVertical, Palette, Sparkles } from '../../src/vendor/icons/index.js'
import type { DialogPanelProps } from '../../src/components/dialog-panel.js'
import { ScrollArea } from '../../src/components/scroll-area.js'
import { useToastHistory } from '../../src/components/toast-history.js'
import { useToast } from '../../src/components/toast-host.js'
import { ShellButton } from '../shell/skin.js'
import './essentials.css'

const files = [
  { value: 'create', label: '最近', files: [
    { title: '组件规范', meta: '今天编辑', icon: FileText, motion: 'file' },
    { title: '界面探索', meta: '昨天编辑', icon: Folder, motion: 'folder' },
  ] },
  { value: 'explore', label: '浏览', files: [
    { title: '颜色与间距', meta: '12 条规则', icon: Palette, motion: 'palette' },
    { title: '布局与层级', meta: '6 个示例', icon: Layers, motion: 'layers' },
  ] },
  { value: 'collect', label: '收藏', files: [
    { title: '交互细节', meta: '8 个收藏', icon: Heart, motion: 'favorite' },
    { title: '设计灵感', meta: '3 个收藏', icon: Sparkles, motion: 'sparkles' },
  ] },
]

export const tabSections = files.map(({ value, label, files }) => ({
  value, label, content: <div className="eu-show-tab-files">{files.map(file =>
    <div className="eu-show-tab-file" key={file.title}>
      <span aria-hidden="true"><file.icon data-eu-icon-entry={file.motion} size={file.icon === FileText ? 21 : 17} absoluteStrokeWidth strokeWidth={1.5} /></span>
      <strong>{file.title}</strong><small>{file.meta}</small>
    </div>)}</div>,
}))

const sizes = [
  ['both', '自由调整', MoveDiagonal2],
  ['vertical', '仅调高度', MoveVertical],
  ['horizontal', '仅调宽度', MoveHorizontal],
  ['none', '固定尺寸', LockKeyhole],
] as const

export function useNoteOptions(variant: 'ghost' | 'secondary' = 'ghost') {
  const [index, setIndex] = useState(0)
  const [warning, setWarning] = useState(false)
  const [resize, label, Direction] = sizes[index]
  const counterMode = warning ? 'warning' : 'always'
  const settings = <div className="eu-note-options">
    <ShellButton variant={variant} size="sm" onPress={() => setIndex(value => (value + 1) % sizes.length)}>
      <Direction size={14} aria-hidden="true" />{label}
    </ShellButton>
    <ShellButton variant={variant} size="sm" onPress={() => setWarning(value => !value)}>
      <CircleGauge size={14} aria-hidden="true" />{warning ? '临近上限提示' : '始终提示'}
    </ShellButton>
  </div>
  return { props: { resize, counterMode }, settings } as const
}

const albums = [
  ['山野', 18], ['海岸', 7], ['林间', 12], ['风口', 6], ['薄雾', 15],
  ['雪线', 8], ['云海', 22], ['潮汐', 4], ['灯塔', 9],
] as const

export function ScrollPreview() {
  return <div className="eu-example-scroll">
    <strong>最近影集</strong>
    <ScrollArea label="最近影集" className="eu-scroll-fade">
      <ul>{albums.map(([title, count]) => <li key={title}>
        <span>{title}</span><span>{count} 张</span>
      </li>)}</ul>
    </ScrollArea>
  </div>
}

function AlbumFlag({ album: [name, count], action }: { album: typeof albums[number]; action: string }) {
  const toast = useToast()
  const [active, setActive] = useState(false)
  function toggle() {
    const title = (active ? '已取消' : '已') + action + '「' + name + '」'
    setActive(!active)
    toast.add({ title, tone: 'success' })
  }
  return <div className="eu-example-archive-row">
    <div><strong>{name}</strong><span>{count} 张照片</span></div>
    <ShellButton size="sm" variant="secondary" onPress={toggle}>
      {active ? '取消' + action : action + '影集'}
    </ShellButton>
  </div>
}

export function ArchivePreview({ Confirm, cancel, historyVariant = 'ghost' }: {
  historyVariant?: 'ghost' | 'secondary'
  Confirm: ComponentType<DialogPanelProps>
  cancel?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [archiveId, setArchiveId] = useState<string>()
  const toast = useToast()
  const history = useToastHistory()
  function restore() {
    setArchiveId(undefined)
    toast.add({ title: '已恢复「海岸」', tone: 'success' })
  }
  function archive() {
    setOpen(false)
    setArchiveId(toast.add({ title: '已归档「海岸」', tone: 'success', timeout: 8000,
      action: { label: '撤销', onPress: restore } }))
  }
  return <div className="eu-example-archive">
    <div className="eu-example-archive-row">
      <div><strong>海岸</strong><span>{archiveId ? '已归档' : '7 张照片'}</span></div>
      <ShellButton size="sm" variant="secondary" onPress={() => {
        if (!archiveId) return setOpen(true)
        toast.close(archiveId)
        restore()
      }}>
        {archiveId ? '恢复影集' : '归档影集'}
      </ShellButton>
    </div>
    <AlbumFlag album={albums[0]} action="收藏" />
    <AlbumFlag album={albums[2]} action="置顶" />
    <ShellButton variant={historyVariant} size="sm" isDisabled={!history.length} onPress={() => {
      // Hand off this example's pending notifications to the read-only log.
      // On a short screen a floating stack would cover its last rows and footer.
      toast.close()
      setShowHistory(true)
    }}>
      <History aria-hidden="true" size={14} />通知记录{history.length ? ' · ' + history.length : ''}
    </ShellButton>
    <Confirm open={open} onOpenChange={setOpen} role="alertdialog" title="归档「海岸」？"
      description="影集将移出最近列表，照片仍会保留。"
      actions={<>{cancel}<ShellButton size="md" variant="primary" onPress={archive}>归档</ShellButton></>} />
    <Confirm title="通知记录" open={showHistory} onOpenChange={setShowHistory} closeLabel="关闭">
      <ol className="eu-example-history">{history.map(item => <li key={item.id}>
        <CircleCheck size={16} aria-hidden="true" />
        <span>{item.title}</span>
        <time dateTime={new Date(item.time).toISOString()}>{new Date(item.time).toLocaleTimeString('zh-CN', { hour12: false })}</time>
      </li>)}</ol>
    </Confirm>
  </div>
}
