'use client'

import { memo, useMemo, type MouseEvent, type ReactNode } from 'react'
import { Search } from '../vendor/icons/index.js'
import { withSelection } from './choice.js'
import type { SearchItem } from './types.js'

type Actions = {
  onPoint: (id: string, index: number) => void
  onActivate: (index: number, event: MouseEvent<HTMLLIElement>) => void
}

function highlight(text: string, query: string) {
  const start = query && text.toLocaleLowerCase().indexOf(query)
  if (typeof start !== 'number' || start < 0) return text
  return <>{text.slice(0, start)}<mark>{text.slice(start, start + query.length)}</mark>{text.slice(start + query.length)}</>
}

const SpotlightOption = /* @__PURE__ */ memo(function SpotlightOption({ title, description, icon, index, id, itemId, term, selected, onPoint, onActivate }: Actions & {
  title: string; description?: string; icon?: ReactNode; index: number; id: string; itemId: string; term: string; selected: boolean
}) {
  return <li id={id} role="option" aria-selected={selected}
    onMouseDown={event => event.preventDefault()}
    onPointerMove={event => {
      if (event.pointerType === 'mouse' && !event.buttons && (event.movementX || event.movementY)) onPoint(itemId, index)
    }}
    onClick={event => onActivate(index, event)}>
    <span className="eu-spot-item-icon" aria-hidden="true">{icon ?? <Search data-eu-icon-action="focus" size={18} aria-hidden="true" />}</span>
    <div><strong>{highlight(title, term)}</strong>{description && <p>{highlight(description, term)}</p>}</div>
  </li>
})

type ResultsProps = Actions & {
  results: readonly Pick<SearchItem, 'id' | 'title' | 'description' | 'icon'>[]
  term: string
  active: number
  optionId: (index: number) => string
}

function sameResults(a: ResultsProps, b: ResultsProps) {
  if (a.active !== b.active || a.term !== b.term || a.optionId !== b.optionId ||
      a.onPoint !== b.onPoint || a.onActivate !== b.onActivate) return false
  if (a.results === b.results) return true
  return a.results.length === b.results.length && a.results.every((item, i) => {
    const next = b.results[i]
    return item.id === next.id && item.title === next.title &&
      item.description === next.description && Object.is(item.icon, next.icon)
  })
}

// Parent refreshes with unchanged labels skip reconciliation of the whole list.
// Moving the choice still reuses the existing elements except the selected row.
export const SpotlightResults = /* @__PURE__ */ memo(function SpotlightResults({
  results, active, optionId, term, onPoint, onActivate,
}: ResultsProps) {
  const options = useMemo(() => results.map((item, index) => <SpotlightOption key={item.id} title={item.title}
    description={item.description} icon={item.icon} index={index} id={optionId(index)} itemId={item.id}
    term={term} selected={false} onPoint={onPoint} onActivate={onActivate} />),
    [results, optionId, term, onPoint, onActivate])
  return withSelection(options, active)
}, sameResults)
