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
  const previousPositions = useRef<Map<Element, DOMRect> | null>(null)
  const { reducedMotion } = useTheme()
  const term = query.trim().toLocaleLowerCase()
  const visible = term ? items.filter(item =>
    [item.name, item.title, item.description, ...item.tags].join(' ').toLocaleLowerCase().includes(term)) : items
  const order = visible.map(item => item.id).join(' ')
  function changeQuery(value: string) {
    if (!reducedMotion && grid.current) {
      previousPositions.current = new Map(Array.from(grid.current.children, card => [card, card.getBoundingClientRect()]))
    }
    onQueryChange(value)
  }
  useLayoutEffect(() => {
    const before = previousPositions.current
    previousPositions.current = null
    if (!before || reducedMotion || !grid.current) return
    const header = grid.current.closest('.eu-suite-shell')?.querySelector('.eu-suite-header')
    const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 0)
    const width = document.documentElement.clientWidth
    const inView = (rect: DOMRect) => rect.bottom > top && rect.top < window.innerHeight &&
      rect.right > 0 && rect.left < width
    const slots = Array.from(grid.current.children, card => ({ card, rect: card.getBoundingClientRect() }))
    const moves = []
    for (const { card, rect } of slots) {
      const old = before.get(card)
      if (!old) continue
      if (!inView(rect)) continue
      const dx = old.left - rect.left
      const dy = old.top - rect.top
      const distance = Math.hypot(dx, dy)
      if (distance < 1) continue
      // Follow the painted card only across a nearby, empty lane. When clearing
      // restores other cards, their newly visible controls must be reachable.
      const nearby = inView(old) && old.top >= top && rect.top >= top &&
        Math.abs(dx) <= width / 2 && Math.abs(dy) <= (window.innerHeight - top) / 2
      const clear = nearby && !slots.some(slot => slot.card !== card &&
        slot.rect.left < Math.max(old.right, rect.right) && slot.rect.right > Math.min(old.left, rect.left) &&
        slot.rect.top < Math.max(old.bottom, rect.bottom) && slot.rect.bottom > Math.min(old.top, rect.top))
      const scale = clear ? 1 : Math.min(1, 16 / distance)
      moves.push({ card, x: dx * scale + 'px', y: dy * scale + 'px' })
    }
    // A glass demo hosts its own fixed portals. Transforming that ancestor
    // would make the card the containing block for a full-screen backdrop.
    const animations = moves.map(({ card, x, y }) => card.animate(
      library === 'glass' ? [{ left: x, top: y }, { left: '0px', top: '0px' }]
        : [{ translate: x + ' ' + y }, { translate: 'none' }], { duration: 160, easing: 'ease-out' },
    ))
    return () => animations.forEach(animation => animation.cancel())
  }, [order, library, reducedMotion])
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
