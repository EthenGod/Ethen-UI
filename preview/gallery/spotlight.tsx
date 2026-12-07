import { useContext, useMemo } from 'react'
import { AppWindow, Bell, Columns2, GalleryHorizontalEnd, ListCollapse, ListFilter, MessageCircle, MousePointer2,
  PanelRight, PanelsTopLeft, Rows3, SlidersHorizontal, TextCursorInput, ToggleLeft, WalletCards } from 'lucide-react'
import { GallerySkinContext } from '../shell/skin.js'
import type { LucideIcon } from 'lucide-react'
import type { ShowcaseItem } from './types.js'

const icons = {
  buttons: [MousePointer2, 'point'], fields: [TextCursorInput, 'caret'],
  selection: [ToggleLeft, 'toggle'], switch: [ToggleLeft, 'toggle'], select: [ListFilter, 'filter'],
  tabs: [PanelsTopLeft, 'tab'], segmented: [GalleryHorizontalEnd, 'page'], slider: [SlidersHorizontal, 'tune'],
  card: [WalletCards, 'stack'], surface: [WalletCards, 'stack'],
  popover: [MessageCircle, 'speech'], tooltip: [MessageCircle, 'speech'],
  modal: [AppWindow, 'window'], dialog: [AppWindow, 'window'], sheet: [PanelRight, 'reveal'],
  feedback: [Bell, 'bell'], accordion: [ListCollapse, 'rows'], resizable: [Columns2, 'divide'], skeleton: [Rows3, 'skeleton'],
} satisfies Record<string, [LucideIcon, string]>
export interface GallerySearchProps {
  items: ShowcaseItem[]
  onSelect: (item: ShowcaseItem) => void
  defaultOpen: boolean
}

export function GallerySearch({ items, onSelect, defaultOpen }: GallerySearchProps) {
  const { SpotlightSearch } = useContext(GallerySkinContext)
  const entries = useMemo(() => items.map(item => {
    const category = item.id.replace(/^glass-/, '')
    const entry = icons[category as keyof typeof icons]
    const Icon = entry?.[0]
    return { ...item, keywords: item.tags, icon: Icon && <Icon size={18} data-eu-icon-action={entry[1]} aria-hidden="true" /> }
  }), [items])
  return <SpotlightSearch items={entries} onSelect={onSelect} defaultOpen={defaultOpen} placeholder="查找组件…" />
}
