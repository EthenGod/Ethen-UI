import type { ComponentType } from 'react'

export type GalleryCategory = 'components' | 'motion' | 'glass' | 'recipes'

export interface ShowcaseItem {
  id: string
  name: string
  title: string
  description: string
  category: GalleryCategory
  source: string
  tags: string[]
  code: string
  Preview: ComponentType
  stageClassName?: string
  featured?: boolean
  wide?: boolean
}
