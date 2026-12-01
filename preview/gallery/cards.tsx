import { useLayoutEffect, useRef } from 'react'
import { Code2, Maximize2, Search } from 'lucide-react'
import { ShellButton, ShellSearch, ShellSurface } from '../shell/skin.js'
import { useTheme } from '../../src/theme.js'
import type { ShowcaseItem } from './types.js'

export type LibraryStyle = 'default' | 'glass'
export type InspectMode = 'preview' | 'code'
export type InspectHandler = (item: ShowcaseItem, mode: InspectMode, trigger: HTMLButtonElement) => void

function ComponentCard({ item, onInspect }: { item: ShowcaseItem; onInspect: InspectHandler }) {
  const Preview = item.Preview
  return <ShellSurface className="eu-suite-card" role="article" data-component={item.id} aria-labelledby={'title-' + item.id}>
    <header className="eu-suite-card-head">
      <h2 id={'title-' + item.id}>{item.title}</h2>
      <ShellButton aria-label={'查看 ' + item.name + ' 最小用法'} onPress={event => onInspect(item, 'code', event.target as HTMLButtonElement)}><Code2 size={15} />最小用法</ShellButton>
    </header>
    <div className={'eu-show-stage eu-suite-stage ' + (item.stageClassName ?? '')}><Preview /></div>
    <footer className="eu-suite-card-foot"><code>{item.name}</code><ShellButton aria-label={'放大 ' + item.name + ' 预览'} onPress={event => onInspect(item, 'preview', event.target as HTMLButtonElement)}>展开预览<Maximize2 size={13} /></ShellButton></footer>
  </ShellSurface>
}
export interface CollectionControls {
  query: string
  onQueryChange: (value: string) => void
  onInspect: InspectHandler
}

export function CollectionBrowser({ library, items, query, onQueryChange, onInspect }: CollectionControls & {
  library: LibraryStyle
  items: ShowcaseItem[]
}) {
  const searchInput = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const previousPositions = useRef<Map<Element, { x: number; y: number }> | null>(null)
  const { reducedMotion } = useTheme()
  const term = query.trim().toLocaleLowerCase()
  const visible = term ? items.filter(item =>
    [item.name, item.title, item.description, ...item.tags].join(' ').toLocaleLowerCase().includes(term)) : items
  function changeQuery(value: string) {
    if (!reducedMotion && grid.current) {
      previousPositions.current = new Map(Array.from(grid.current.children, card => {
        const rect = card.getBoundingClientRect()
        return [card, { x: rect.left + window.scrollX, y: rect.top + window.scrollY }]
      }))
    }
    onQueryChange(value)
  }
  useLayoutEffect(() => {
    const before = previousPositions.current
    previousPositions.current = null
    if (!before || reducedMotion || !grid.current) return
    const moves = []
    for (const card of grid.current.children) {
      const old = before.get(card)
      if (!old) continue
      const rect = card.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top >= window.innerHeight) continue
      const dx = old.x - rect.left - window.scrollX
      const dy = old.y - rect.top - window.scrollY
      const distance = Math.hypot(dx, dy)
      if (distance < 1) continue
      const scale = Math.min(1, 16 / distance)
      moves.push({ card, left: dx * scale + 'px', top: dy * scale + 'px' })
    }
    // Relative offsets keep fixed-position portals anchored to the viewport.
    const animations = moves.map(({ card, left, top }) => card.animate(
      [{ left, top }, { left: '0px', top: '0px' }], { duration: 160, easing: 'ease-out' },
    ))
    return () => animations.forEach(animation => animation.cancel())
  }, [term, reducedMotion])
  function clearSearch() {
    changeQuery('')
    searchInput.current?.focus()
  }
  return <>
    <div className="eu-suite-toolbar">
      <div className="eu-suite-section-title"><h2>组件预览</h2>
        <span role="status" aria-atomic="true">{visible.length}<span className="eu-suite-sr"> 个组件</span></span>
      </div>
      <ShellSearch value={query} onChange={changeQuery} inputRef={searchInput} />
    </div>
    {visible.length ? <div ref={grid} className="eu-suite-grid" data-library={library}>
      {visible.map(item => <ComponentCard key={item.id} item={item} onInspect={onInspect} />)}
    </div> : <div className="eu-suite-empty">
      <Search size={28} aria-hidden="true" /><h3>没有找到组件</h3>
      <ShellButton variant="secondary" onPress={clearSearch}>清空搜索</ShellButton>
    </div>}
  </>
}
