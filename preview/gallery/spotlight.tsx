import { useContext, useMemo } from 'react'
import { GallerySkinContext } from '../shell/skin.js'
import { matchesDemo } from './search.js'
import { componentIcons } from './component-icons.js'
import type { ShowcaseItem } from './types.js'

export interface GallerySearchProps {
  items: ShowcaseItem[]
  onSelect: (item: ShowcaseItem) => void
  defaultOpen: boolean
}

export function GallerySearch({ items, onSelect, defaultOpen }: GallerySearchProps) {
  const { SpotlightSearch } = useContext(GallerySkinContext)
  const entries = useMemo(() => items.map(item => {
    const category = item.id.replace(/^glass-/, '')
    return { ...item, icon: componentIcons[category] }
  }), [items])
  return <SpotlightSearch items={entries} match={matchesDemo} onSelect={onSelect} defaultOpen={defaultOpen} placeholder="查找组件…" />
}
