'use client'

import { Button } from '@heroui/react/button'
import { Card } from '@heroui/react/card'
import { useTheme } from '../theme.js'
import { InlineSearch } from '../search/inline.js'
import { Spotlight, type SearchActionProps } from '../search/spotlight.js'
import type { FocusSearchProps, SearchFieldSkinProps, SearchItem, SpotlightSearchProps } from '../search/types.js'
import { SearchInput } from './fields.js'

function Field({ inputRef, onChange, suggestions, ...props }: SearchFieldSkinProps) {
  return <><SearchInput {...props} ref={inputRef} className="eu-suite-search" onValueChange={onChange} />{suggestions}</>
}
function Action(props: SearchActionProps) { return <Button {...props} size="sm" variant="ghost" /> }

export function FocusSearch<T extends SearchItem>(props: FocusSearchProps<T>) {
  return <InlineSearch {...props} reduced={useTheme().reducedMotion} Field={Field} Surface={Card} />
}
export function SpotlightSearch<T extends SearchItem>(props: SpotlightSearchProps<T>) {
  return <Spotlight {...props} reduced={useTheme().reducedMotion} Action={Action} Surface={Card} />
}
