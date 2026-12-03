import type { ComponentType } from 'react'

export interface ShowcaseItem {
  id: string
  name: string
  title: string
  description: string
  source: string
  tags: string[]
  code: string
  Preview: ComponentType
  stageClassName?: string
}
