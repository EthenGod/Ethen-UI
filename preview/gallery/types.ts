import type { ComponentType } from 'react'

export interface ShowcaseItem {
  readonly id: string
  readonly name: string
  readonly title: string
  readonly description: string
  readonly source: string
  readonly tags: readonly string[]
  readonly code: string
  readonly Preview: ComponentType<{ enlarged?: boolean }>
  readonly stageClassName?: string
}
