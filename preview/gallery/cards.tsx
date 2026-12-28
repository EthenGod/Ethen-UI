import { memo, useContext, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Code2, Maximize2, SearchX } from '../../src/vendor/icons/index.js'
import { GallerySkinContext, ShellButton, ShellSurface, ShellTooltip } from '../shell/skin.js'
import { useTheme } from '../../src/theme.js'
import { matchesDemo } from './search.js'
import { useFilterMotion } from './filter-motion.js'
import type { ShowcaseItem } from './types.js'

export type LibraryStyle = 'default' | 'glass'
export type InspectMode = 'preview' | 'code'
export type InspectHandler = (item: ShowcaseItem, mode: InspectMode, trigger: HTMLButtonElement) => void

// Both catalogs are static. Typing in the reading sample shouldn't render
// every demo. Local input, context and filter exits still update each card.
const ComponentCard = memo(function ComponentCard({ item, onInspect, library, exit }: {
  item: ShowcaseItem; onInspect: InspectHandler; library: LibraryStyle; exit?: CSSProperties
}) {
  return <ShellSurface className="eu-suite-card" role={exit ? undefined : 'article'} data-component={exit ? undefined : item.id}
    data-filter-exit={exit ? item.id : undefined} style={exit} aria-hidden={exit ? true : undefined} inert={Boolean(exit)} aria-labelledby={'title-' + item.id}
    data-eu-glass-host={library === 'glass' ? 'group' : undefined}>
    <CardContents item={item} onInspect={onInspect} />
  </ShellSurface>
})

// A filter exit changes the shell geometry, not the contents. Preserve the
// mounted examples while a fast clear can still bring them back.
const CardContents = memo(function CardContents({ item, onInspect }: { item: ShowcaseItem; onInspect: InspectHandler }) {
  const Preview = item.Preview
  return <>
    <header className="eu-suite-card-head">
      <h2 id={'title-' + item.id}>{item.title}</h2>
      <ShellTooltip label="最小用法">
        <ShellButton isIconOnly aria-label={'查看 ' + item.name + ' 最小用法'} onPress={event => onInspect(item, 'code', event.target as HTMLButtonElement)}><Code2 size={16} data-eu-icon-action="code" aria-hidden="true" /></ShellButton>
      </ShellTooltip>
    </header>
    <div className={'eu-show-stage eu-suite-stage ' + (item.stageClassName ?? '')}><Preview /></div>
    <footer className="eu-suite-card-foot">
      <code>{item.name}</code>
      <ShellTooltip label="展开预览">
        <ShellButton isIconOnly aria-label={'放大 ' + item.name + ' 预览'} onPress={event => onInspect(item, 'preview', event.target as HTMLButtonElement)}><Maximize2 size={16} data-eu-icon-action="expand" aria-hidden="true" /></ShellButton>
      </ShellTooltip>
    </footer>
  </>
})
export interface CollectionControls {
  label: string
  onInspect: InspectHandler
}

function matchesQuery(items: ShowcaseItem[], value: string) {
  return value.trim() ? items.filter(item => matchesDemo(item, value)) : items
}

export function CollectionBrowser({ library, items, label, onInspect }: CollectionControls & {
  library: LibraryStyle
  items: ShowcaseItem[]
}) {
  const { FocusSearch } = useContext(GallerySkinContext)
  const searchInput = useRef<HTMLInputElement>(null)
  const { reducedMotion } = useTheme()
  // A committed library change mounts a fresh collection. Typing here should
  // leave the global search, reading sample and shell alone.
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<ShowcaseItem | null>(null)
  const matches = useMemo(() => matchesQuery(items, query), [items, query])
  const visible = selection && query === selection.title && matches.includes(selection) ? [selection] : matches
  const { grid, exits, capture } = useFilterMotion(visible, library, reducedMotion)
  // Filtering never changes catalog order. Keep outgoing nodes in their
  // original DOM positions so a quick reversal need not move whole cards.
  const active = new Set(visible)
  const rendered = exits.size ? items.filter(item => active.has(item) || exits.has(item.id)) : visible
  function changeQuery(value: string, selected?: ShowcaseItem) {
    capture(selected ? [selected] : matchesQuery(items, value))
    setSelection(selected ?? null)
    setQuery(value)
  }
  function clearSearch() {
    changeQuery('')
    searchInput.current?.focus({ preventScroll: true })
  }
  return <section id="components" className="eu-suite-components" data-filtering={query.trim() ? '' : undefined} tabIndex={-1} aria-label={label}>
    <div className="eu-suite-toolbar">
      <div className="eu-suite-section-title"><h2>组件预览</h2>
        <span role="status" aria-atomic="true">{visible.length}<span className="eu-suite-sr"> 个组件</span></span>
      </div>
      <FocusSearch label="搜索组件" placeholder="搜索组件…" clearLabel="清空组件搜索" suggestionsLabel="组件搜索建议"
        value={query} onValueChange={changeQuery} inputRef={searchInput} resultsRef={grid} matches={matches} />
    </div>
    <div ref={grid} className="eu-suite-grid" data-library={library}>
      {rendered.map(item => <ComponentCard key={item.id} item={item} library={library} onInspect={onInspect}
        exit={active.has(item) ? undefined : exits.get(item.id)} />)}
      {!visible.length && <div className="eu-suite-empty">
        <SearchX data-eu-icon-entry="empty-search" size={28} aria-hidden="true" /><h3>没有找到组件</h3>
        <ShellButton variant="secondary" onPress={clearSearch}>清空搜索</ShellButton>
      </div>}
    </div>
  </section>
}
