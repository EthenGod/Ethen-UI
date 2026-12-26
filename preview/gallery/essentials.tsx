import { useState, type ComponentType, type ReactNode } from 'react'
import { FileText, Folder, Heart, Layers, Palette, Sparkles } from 'lucide-react'
import type { DialogPanelProps } from '../../src/components/dialog-panel.js'
import { ScrollArea } from '../../src/components/scroll-area.js'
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

const albums = [
  ['山野', 18], ['海岸', 7], ['林间', 12], ['风口', 6], ['薄雾', 15],
  ['雪线', 8], ['云海', 22], ['潮汐', 4], ['灯塔', 9],
] as const

export function ScrollPreview() {
  return <div className="eu-example-scroll">
    <strong>最近影集</strong>
    <ScrollArea label="最近影集" style={{ maxHeight: 148 }}>
      <ul>{albums.map(([title, count]) => <li key={title}>
        <span>{title}</span><span>{count} 张</span>
      </li>)}</ul>
    </ScrollArea>
  </div>
}

export function ArchivePreview({ Confirm, cancel }: {
  Confirm: ComponentType<DialogPanelProps>
  cancel?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [archived, setArchived] = useState(false)
  const toast = useToast()
  function restore() {
    setArchived(false)
    toast.add({ id: 'album', title: '已恢复「海岸」', tone: 'success' })
  }
  function archive() {
    setOpen(false)
    setArchived(true)
    toast.add({ id: 'album', title: '已归档「海岸」', tone: 'success', timeout: 8000,
      action: { label: '撤销', onPress: restore } })
  }
  return <div className="eu-example-archive">
    <div><strong>海岸</strong><span>{archived ? '已归档' : '7 张照片'}</span></div>
    <ShellButton size="md" variant="secondary" onPress={archived ? restore : () => setOpen(true)}>
      {archived ? '恢复影集' : '归档影集'}
    </ShellButton>
    <Confirm open={open} onOpenChange={setOpen} role="alertdialog" title="归档「海岸」？"
      description="影集将移出最近列表，照片仍会保留。"
      actions={<>{cancel}<ShellButton size="md" variant="primary" onPress={archive}>归档</ShellButton></>} />
  </div>
}
