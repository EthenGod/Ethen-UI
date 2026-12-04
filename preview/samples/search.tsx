import { useContext, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { GallerySkinContext, ShellSurface } from '../shell/skin.js'
import { initialPreferences, previewHref } from '../shell/preferences.js'
import type { ShowcaseItem } from '../gallery/types.js'
import type { LibraryStyle } from '../gallery/cards.js'

export function SearchSample({ library, items }: { library: LibraryStyle; items: ShowcaseItem[] }) {
  const { SpotlightSearch } = useContext(GallerySkinContext)
  const [item, setItem] = useState(items[0])
  const Preview = item.Preview
  return <main className="eu-search-example">
    <a className="eu-suite-sample-link" href={previewHref(library, false, initialPreferences())}><ArrowLeft size={14} />返回组件库</a>
    <header><h1>全局聚焦搜索</h1>
      <p>按 Ctrl / ⌘ + K 或 / 查找组件。选择结果即可试用。</p>
      <SpotlightSearch items={items} onSelect={setItem} placeholder="查找组件…"
        match={(entry, query) => [entry.name, entry.title, entry.description, ...entry.tags].some(text => text.toLocaleLowerCase().includes(query))} />
    </header>
    <ShellSurface className="eu-suite-card eu-search-example-card" data-eu-glass-host={library === 'glass' ? 'group' : undefined}>
      <header className="eu-suite-card-head"><h2>{item.title}</h2><code>{item.name}</code></header>
      <div className={'eu-show-stage eu-suite-stage ' + (item.stageClassName ?? '')}><Preview key={item.id} /></div>
    </ShellSurface>
  </main>
}
