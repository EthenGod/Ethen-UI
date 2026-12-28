'use client'

import type { ReactNode } from 'react'
import { Search, X } from '../vendor/icons/index.js'
import { InlineSearch } from '../search/inline.js'
import { Spotlight, type SearchActionProps } from '../search/spotlight.js'
import type { FocusSearchProps, SearchFieldSkinProps, SearchItem, SpotlightSearchProps } from '../search/types.js'
import { GlassButton, GlassField } from './controls.js'
import { GlassSurface, useGlassReducedMotion } from './glass.js'

function Field({ value, label, placeholder, clearLabel, inputRef, inputProps, onChange, suggestions }: SearchFieldSkinProps) {
  return <div className="eu-suite-search eu-suite-glass-search" data-eu-glass-host="field">
    <Search data-eu-icon-action="focus" size={16} aria-hidden="true" />
    <GlassField {...inputProps} type="search" label={label} placeholder={placeholder} ref={inputRef}
      value={value} onChange={event => onChange(event.currentTarget.value)} />
    {value && <GlassButton size="icon" variant="ghost" aria-label={clearLabel}
      onPress={() => { onChange(''); inputRef.current?.focus({ preventScroll: true }) }}><X data-eu-icon-action="dismiss" size={14} aria-hidden="true" /></GlassButton>}
    {suggestions}
  </div>
}
function Surface({ className, children }: { className: string; children: ReactNode }) {
  return <div className={className} data-eu-glass-host="surface">
    <GlassSurface className="eu-search-material eu-suite-material-layer" data-eu-glass-layer="" aria-hidden="true" />
    {children}
  </div>
}
function Action(props: SearchActionProps) { return <GlassButton {...props} variant="ghost" size="small" /> }

export function GlassFocusSearch<T extends SearchItem>(props: FocusSearchProps<T>) {
  return <InlineSearch {...props} reduced={useGlassReducedMotion()} Field={Field} Surface={Surface} />
}
export function GlassSpotlightSearch<T extends SearchItem>(props: SpotlightSearchProps<T>) {
  return <Spotlight {...props} reduced={useGlassReducedMotion()} Action={Action} Surface={Surface} />
}
