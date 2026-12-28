import.meta.glob("../../ethen-fonts/fonts.css", { eager: true })
import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Droplets, Eye, EyeOff, Layers2, Moon, Play, Sun } from '../../src/icons/index.js'
import { specimens, type Skin, type Specimen } from './catalog.js'
import '../../src/components/icon-actions.css'
import '../../preview/gallery/icon-motion.css'
import './review.css'

function Glyph({ item, on, component }: { item: Specimen; on: boolean; component: boolean }) {
  return <span className={component ? 'eu-spot-item-icon' : undefined}
    data-reduce-motion={item.entry && !on || undefined} aria-hidden="true">{item.draw(on)}</span>
}

const preference = matchMedia('(prefers-reduced-motion: reduce)')
const currentSkin = (): Skin => location.hash === '#glass' ? 'glass' : 'default'

function Review() {
  const [skin, setSkin] = useState(currentSkin)
  const [light, setLight] = useState(false)
  const [changed, setChanged] = useState(() => new URLSearchParams(location.search).has('changed'))
  const [blind, setBlind] = useState(false)
  const [system, setSystem] = useState(preference.matches)
  const [quiet, setQuiet] = useState(false)
  const [selected, select] = useState('slider')
  const [playing, setPlaying] = useState(false)
  const timer = useRef(0)
  const frame = useRef(0)
  const groups = useMemo(() => specimens(skin), [skin])
  const updated = groups.flatMap(group => group.items.filter(item => item.changed))
  const current = groups.flatMap(g => g.items).find(item => item.id === selected) ?? updated[0]
  const reduced = system || quiet

  function stop() {
    clearTimeout(timer.current)
    cancelAnimationFrame(frame.current)
    setPlaying(false)
  }
  function filter(active: boolean) {
    if (active && !current.changed) { stop(); select('slider') }
    const url = new URL(location.href)
    if (active) url.searchParams.set('changed', '1')
    else url.searchParams.delete('changed')
    history.replaceState(null, '', url)
    setChanged(active)
  }
  function replay(id: string) {
    stop()
    select(id)
    // Paint the resting shape first, including when a new glyph replaces the
    // one in the magnifier. The original styles interpolate in both directions.
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        setPlaying(true)
        timer.current = window.setTimeout(() => setPlaying(false), 620)
      })
    })
  }
  useEffect(() => {
    function changeSkin() { stop(); setSkin(currentSkin()); select('slider') }
    function changePreference() { stop(); setSystem(preference.matches) }
    window.addEventListener('hashchange', changeSkin)
    preference.addEventListener('change', changePreference)
    return () => {
      window.removeEventListener('hashchange', changeSkin)
      preference.removeEventListener('change', changePreference)
      clearTimeout(timer.current)
      cancelAnimationFrame(frame.current)
    }
  }, [])

  const visible = changed ? [{ name:'本轮调整', items:updated }] : groups
  return <main className="eu-icon-review" data-skin={skin} data-light={light} data-reduce-motion={reduced}>
    <header><div className="eu-icon-width">
      <strong><i aria-hidden="true" />Ethen UI</strong>
      <div className="eu-icon-tools">
        <button aria-pressed={reduced} disabled={system} onClick={() => { stop(); setQuiet(!quiet) }}>
          <span className="eu-icon-switch" />减少动效{system && ' · 系统'}
        </button>
        <button aria-label={light ? '切换深色' : '切换浅色'} onClick={() => setLight(!light)}>
          {light ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>
    </div></header>
    <div className="eu-icon-width">
      <div className="eu-icon-heading">
        <div><h1>图标与动效</h1><p>按实际尺寸展示，点按图标播放一次。</p></div>
        <nav aria-label="组件库风格">
          <a href="#default" aria-current={skin === 'default' ? 'page' : undefined}><Layers2 size={16} />默认风格</a>
          <a href="#glass" aria-current={skin === 'glass' ? 'page' : undefined}><Droplets size={16} />液态玻璃</a>
        </nav>
      </div>
      <div className="eu-icon-workspace">
        <div className="eu-icon-list">
          <div className="eu-icon-filters">
            <button aria-pressed={!changed} onClick={() => filter(false)}>全部 <span>{groups.flatMap(g => g.items).length}</span></button>
            <button aria-pressed={changed} onClick={() => filter(true)}><i className="eu-icon-dot" />本轮调整 <span>{updated.length}</span></button>
            <button aria-pressed={blind} onClick={() => setBlind(!blind)}>
              {blind ? <Eye size={15} /> : <EyeOff size={15} />}{blind ? '显示名称' : '隐藏名称'}
            </button>
          </div>
          {visible.map(group => <section key={group.name}>
            <h2>{group.name}</h2>
            <div className="eu-icon-grid">
              {group.items.map(item => <button key={item.id} className="eu-icon-item" data-icon={item.id}
                aria-label={item.label + (item.changed ? '，本轮调整' : '')} aria-pressed={item === current}
                data-reduce-motion={item !== current || undefined} onClick={() => replay(item.id)}>
                {item.changed && <i className="eu-icon-dot" />}
                <Glyph item={item} on={item === current && playing} component={groups[0].items.includes(item)} />
                {!blind && <small>{item.label}</small>}
              </button>)}
            </div>
          </section>)}
        </div>
        <aside aria-label="图标细节">
          <button className="eu-icon-stage" aria-label="播放放大图标" onClick={() => replay(current.id)}>
            <span key={current.id} className="eu-icon-zoom">
              <Glyph item={current} on={playing} component={groups[0].items.includes(current)} />
            </span>
            <small>4×</small>
          </button>
          <div className="eu-icon-info">
            <div aria-live="polite">
              <h2>{blind ? '原始尺寸' : current.label}<span>{current.size} px</span></h2>
              {!blind && <p>{current.note}</p>}
            </div>
            <button className="eu-icon-play" onClick={() => replay(current.id)}>
              <Play size={14} fill="currentColor" />{reduced ? '查看终态' : '重播动效'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  </main>
}
createRoot(document.getElementById('root')!).render(<Review />)
