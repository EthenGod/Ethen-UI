import { useContext, useMemo } from 'react'
import { Bell, Columns2, MessageCircle, MousePointer2, PanelRight, TextCursorInput, ToggleLeft } from 'lucide-react'
import { GallerySkinContext } from '../shell/skin.js'
import type { ReactElement } from 'react'
import type { ShowcaseItem } from './types.js'

// Draw moving parts separately so a selected row never tears a track,
// splits a window frame, or moves the whole outline of a control.
function glyph(action: string, children: ReactElement[]) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-eu-icon-action={action}>{children}</svg>
}

const card = glyph('stack', [
  <rect key="card" x="3" y="4" width="18" height="16" rx="3" />,
  <path key="title" d="M7 9h7" />, <path key="body" d="M7 14h10" />,
])
const dialog = glyph('window', [
  <rect key="frame" x="2" y="4" width="20" height="16" rx="3" />,
  <rect key="dialog" x="7" y="8" width="10" height="8" rx="1.5" />,
])
const icons: Record<string, ReactElement> = {
  buttons: <MousePointer2 size={18} aria-hidden="true" data-eu-icon-action="point" />,
  fields: <TextCursorInput size={18} aria-hidden="true" data-eu-icon-action="caret" />,
  selection: glyph('check', [
    <rect key="box" x="3" y="3" width="18" height="18" rx="5" />, <path key="check" d="m7.5 12 3 3 6-6" />,
  ]),
  switch: <ToggleLeft size={18} aria-hidden="true" data-eu-icon-action="toggle" />,
  select: glyph('picker', [
    <rect key="box" x="2" y="5" width="20" height="14" rx="3" />, <path key="chevron" d="m8.5 10 3.5 4 3.5-4" />,
  ]),
  tabs: glyph('tab', [
    <path key="page" d="M2 10h20v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" />,
    <path key="tabs" d="M3 10V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4m2 0V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4" />,
    <rect key="active" x="3" y="4" width="8" height="6" rx="1.5" stroke="none" fill="currentColor" />,
  ]),
  segmented: glyph('page', [
    <rect key="group" x="2" y="5" width="20" height="14" rx="4" />,
    <rect key="selection" x="5" y="8" width="6" height="8" rx="1.5" fill="currentColor" stroke="none" />,
  ]),
  slider: glyph('tune', [
    <path key="tracks" d="M3 7h18M3 17h18" />,
    <path key="high" d="M15 4v6" strokeWidth="3" />, <path key="low" d="M8 14v6" strokeWidth="3" />,
  ]),
  card, surface: card,
  popover: <MessageCircle size={18} aria-hidden="true" data-eu-icon-action="speech" />,
  tooltip: <MessageCircle size={18} aria-hidden="true" data-eu-icon-action="speech" />,
  modal: dialog, dialog,
  sheet: <PanelRight size={18} aria-hidden="true" data-eu-icon-action="reveal" />,
  feedback: <Bell size={18} aria-hidden="true" data-eu-icon-action="bell" />,
  accordion: glyph('rows', [
    <path key="rows" d="M3 6h8M3 12h8M3 18h8" />, <path key="chevron" d="m16 10 3 3 3-3" />,
  ]),
  resizable: <Columns2 size={18} aria-hidden="true" data-eu-icon-action="divide" />,
  skeleton: glyph('skeleton', [
    <rect key="image" x="3" y="4" width="18" height="9" rx="2" />, <path key="line" d="M3 18h12" />,
  ]),
}

export interface GallerySearchProps {
  items: ShowcaseItem[]
  onSelect: (item: ShowcaseItem) => void
  defaultOpen: boolean
}

export function GallerySearch({ items, onSelect, defaultOpen }: GallerySearchProps) {
  const { SpotlightSearch } = useContext(GallerySkinContext)
  const entries = useMemo(() => items.map(item => {
    const category = item.id.replace(/^glass-/, '')
    return { ...item, keywords: item.tags, icon: icons[category] }
  }), [items])
  return <SpotlightSearch items={entries} onSelect={onSelect} defaultOpen={defaultOpen} placeholder="查找组件…" />
}
