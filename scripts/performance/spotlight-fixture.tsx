import {createRoot} from 'react-dom/client'
import {Theme, SpotlightSearch} from '../../src/index.js'
import {GlassTheme, GlassSpotlightSearch} from '../../src/glass/index.js'
import '../../src/styles.css'
import '../../src/glass/glass.css'
const glass = new URLSearchParams(location.search).get('style') === 'glass'
const n = Number(new URLSearchParams(location.search).get('n') ?? 1500)
const items = Array.from({length:n}, (_, i) => ({id:String(i), title:'Component ' + i, description:'This example has a visual and keyboard accessible result row ' + i}))
const onSelect = (item: (typeof items)[number]) => document.body.setAttribute('data-picked', item.id)
createRoot(document.getElementById('root')!).render(glass
  ? <GlassTheme mode="dark"><GlassSpotlightSearch items={items} onSelect={onSelect} /></GlassTheme>
  : <Theme mode="dark"><SpotlightSearch items={items} onSelect={onSelect} /></Theme>)
