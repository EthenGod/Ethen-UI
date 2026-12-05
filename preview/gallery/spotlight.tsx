import { useContext, useMemo } from 'react'
import { AppWindow, Bell, Columns2, GalleryHorizontalEnd, ListCollapse, ListFilter, MessageCircle, MousePointer2,
  PanelRight, PanelsTopLeft, Rows3, SlidersHorizontal, TextCursorInput, ToggleLeft, WalletCards } from 'lucide-react'
import { GallerySkinContext } from '../shell/skin.js'
import type { ShowcaseItem } from './types.js'

const icons = {
  buttons: MousePointer2, fields: TextCursorInput, selection: ToggleLeft, switch: ToggleLeft, select: ListFilter,
  tabs: PanelsTopLeft, segmented: GalleryHorizontalEnd, slider: SlidersHorizontal, card: WalletCards, surface: WalletCards,
  popover: MessageCircle, tooltip: MessageCircle, modal: AppWindow, dialog: AppWindow, sheet: PanelRight,
  feedback: Bell, accordion: ListCollapse, resizable: Columns2, skeleton: Rows3,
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
    const Icon = icons[category as keyof typeof icons]
    return { ...item, keywords: item.tags, icon: Icon && <Icon size={18} aria-hidden="true" /> }
  }), [items])
  return <SpotlightSearch items={entries} onSelect={onSelect} defaultOpen={defaultOpen} placeholder="查找组件…" />
}
