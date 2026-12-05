import type { ComponentType, InputHTMLAttributes, ReactNode, RefObject } from 'react'

export interface SearchItem {
  id: string
  title: string
  name?: string
  description?: string
  keywords?: readonly string[]
  icon?: ReactNode
}

export interface FocusSearchProps<T extends SearchItem = SearchItem> {
  /** The caller owns the query and supplies its matching suggestions in navigation order. */
  value: string
  matches: readonly T[]
  onValueChange: (value: string, selected?: T) => void
  label?: string
  placeholder?: string
  clearLabel?: string
  suggestionsLabel?: string
  inputRef?: RefObject<HTMLInputElement | null>
  /** Use the stable result container (including its empty state) to enclose field, suggestions and results in one rounded opening. */
  resultsRef?: RefObject<HTMLElement | null>
  className?: string
}

export interface SpotlightSearchProps<T extends SearchItem = SearchItem> {
  items: readonly T[]
  onSelect: (item: T) => void
  label?: string
  placeholder?: string
  /** Open the native search dialog when the component first mounts. */
  defaultOpen?: boolean
  /** Mount one shortcut owner per document. Additional triggers can opt out. */
  shortcuts?: boolean
  match?: (item: T, query: string) => boolean
  className?: string
}

export interface SearchFieldSkinProps {
  value: string
  label: string
  placeholder: string
  clearLabel: string
  onChange: (text: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  inputProps: Pick<InputHTMLAttributes<HTMLInputElement>, 'role' | 'aria-autocomplete' | 'aria-controls' | 'aria-expanded' | 'aria-activedescendant' | 'autoComplete' | 'autoCorrect' | 'autoCapitalize' | 'spellCheck'>
  suggestions: ReactNode
}
export type SearchSurface = ComponentType<{ children: ReactNode; className: string }>
