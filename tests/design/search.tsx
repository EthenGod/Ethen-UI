import { useState } from 'react'
import { FocusSearch, SpotlightSearch } from '../../src/index.js'
import { GlassFocusSearch, GlassSpotlightSearch, GlassTheme } from '../../src/glass/index.js'

const items = [{ id: 'input', title: '输入框' }, { id: 'tabs', title: '标签页' }]

export function SearchCase({ glass, mode }: { glass: boolean; mode: 'dark' | 'light' }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const Inline = glass ? GlassFocusSearch : FocusSearch
  const Global = glass ? GlassSpotlightSearch : SpotlightSearch
  const controls = <section style={{ maxWidth: 440, padding: 16, display: 'grid', gap: 16 }}>
    <Inline label="筛选项目" value={query} matches={items.filter(item => item.title.includes(query))} onValueChange={setQuery} />
    <Global items={items} onSelect={item => setSelected(item.title)} />
    <output>{selected}</output>
  </section>
  return glass ? <GlassTheme mode={mode}>{controls}</GlassTheme> : controls
}
