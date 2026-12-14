import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Theme, SpotlightSearch } from '../../src/index.js'
import { GlassTheme, GlassSpotlightSearch } from '../../src/glass/index.js'
import '../../src/styles.css'
import '../../src/glass/glass.css'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const items = Array.from({ length: Number(params.get('n') ?? 1500) }, (_, i) => ({
  id: String(i), title: 'Component ' + i, description: 'This example has a visual and keyboard accessible result row ' + i,
}))
const root = createRoot(document.getElementById('root')!)
function render(revision: number) {
  const onSelect = (item: (typeof items)[number]) => {
    document.body.dataset.picked = item.id
    document.body.dataset.revision = String(revision)
  }
  root.render(glass
    ? <GlassTheme mode="dark"><GlassSpotlightSearch items={items} onSelect={onSelect} /></GlassTheme>
    : <Theme mode="dark"><SpotlightSearch items={items} onSelect={onSelect} /></Theme>)
}
render(0)
// Model unrelated parent commits. The visible index stays put but the handler changes.
let revision = 0
window.addEventListener('refresh-index', () => flushSync(() => render(++revision)))
