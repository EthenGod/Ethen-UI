type RGB = [number, number, number]

const darkInk: RGB = [2, 5, 8]
const lightInk: RGB = [249, 251, 253]
const highlight: RGB = [187, 196, 205]
const weights = [.2126, .7152, .0722]

function channel(value: number) {
  value /= 255
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
}

function luminance(rgb: RGB) {
  return rgb.reduce((sum, value, i) => sum + weights[i] * channel(value), 0)
}

function blend(back: RGB, ink: RGB, alpha: number): RGB {
  return [0, 1, 2].map(i => back[i] + (ink[i] - back[i]) * alpha) as RGB
}

function contrast(a: RGB, b: RGB) {
  const x = luminance(a) + .05
  const y = luminance(b) + .05
  return Math.max(x, y) / Math.min(x, y)
}

function color(rgb: RGB, alpha = 1) {
  return 'rgb(' + rgb.map(Math.round).join(' ') + ' / ' + alpha + ')'
}

function palette(back: RGB, glass: boolean) {
  const bright = luminance(back) > .24
  const ink = bright ? darkInk : lightInk
  const glow = bright ? highlight : lightInk
  // In a light scene the highlight works against contrast. Keep headroom
  // in the resting tint before adding the brighter activity layer.
  const glowMix = bright ? (glass ? .15 : .24) : .3
  let opacity = bright ? .47 : .42
  let rest = blend(back, ink, opacity)
  let active = blend(rest, glow, glowMix)
  while (opacity < .8 && (contrast(rest, back) < 3.2 || contrast(active, back) < 3.15)) {
    opacity = Math.round((opacity + .02) * 100) / 100
    rest = blend(back, ink, opacity)
    active = blend(rest, glow, glowMix)
  }
  return glass ? [color(ink, opacity), color(glow, glowMix)] : [color(rest), color(active)]
}

/** Use the gallery's own SVG or a DOM background color. Rasterize the SVG
 * once per palette/viewport change, never by reading a page screenshot. */
export function observeRailBackdrop(host: HTMLElement, rail: HTMLElement) {
  const doc = host.ownerDocument
  const win = doc.defaultView!
  const glass = host.dataset.library === 'glass'
  const wallpaper = host.querySelector('.eu-suite-wallpaper svg')
  const canvas = doc.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { layout() {}, update() {}, dispose() {} }
  const flat = win.matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce), (prefers-contrast: more)')
  let profile: RGB[] = []
  let previousSize = ''
  let previousMode = ''
  let generation = 0
  let timer: number | undefined
  let since = 0
  let changed = 0
  let pending: RGB | undefined
  let current: RGB | undefined
  let sampleBand = ''
  let box = { start: 0, length: 0, height: 1 }

  function clearPending() {
    win.clearTimeout(timer)
    timer = undefined
    pending = undefined
  }

  function clear() {
    clearPending()
    profile = []
    current = undefined
    sampleBand = ''
    rail.style.removeProperty('--eu-doc-live-ink')
    rail.style.removeProperty('--eu-doc-live-active')
  }

  function commit() {
    timer = undefined
    if (!pending) return
    const now = win.performance.now()
    const left = Math.min(changed + 95, since + 220) - now
    if (left > 1) {
      timer = win.setTimeout(commit, left)
      return
    }
    current = pending
    pending = undefined
    const [rest, active] = palette(current, glass)
    rail.style.setProperty('--eu-doc-live-ink', rest)
    rail.style.setProperty('--eu-doc-live-active', active)
  }

  function update(start: number, length: number, height: number) {
    box = { start, length, height }
    if (!profile.length || !length || !height) return
    const first = Math.max(0, Math.floor(start / height * profile.length / 2) * 2)
    const last = Math.min(profile.length - 1, Math.ceil((start + length) / height * profile.length / 2) * 2)
    const band = first + ':' + last
    if (sampleBand === band) return
    sampleBand = band
    const slice = profile.slice(first, Math.max(first, last) + 1)
    if (!slice.length) return
    const bright = luminance(slice[Math.floor(slice.length / 2)]) > .24
    // Choose the weakest backdrop along the whole visible thumb, not just
    // the center. This prevents a bright section hiding its darker end.
    const target = slice.reduce((a, b) => (bright ? luminance(b) < luminance(a) : luminance(b) > luminance(a)) ? b : a)
    // Hysteresis ignores subtle wallpaper changes while crossing adjacent bands.
    if (current && Math.abs(luminance(current) - luminance(target)) < .018) {
      clearPending()
      return
    }
    if (pending && Math.abs(luminance(pending) - luminance(target)) < .01) return
    const now = win.performance.now()
    if (!pending) since = now
    changed = now
    pending = target
    if (timer === undefined) timer = win.setTimeout(commit, 95)
  }

  function useProfile(next: RGB[]) {
    profile = next
    sampleBand = ''
    update(box.start, box.length, box.height)
  }

  function layout(force = false) {
    const w = win.innerWidth
    const h = win.innerHeight
    const side = win.getComputedStyle(rail).direction
    const key = [w, h, side, host.dataset.scene, host.dataset.euMode, flat.matches].join('/')
    if (key === previousSize && !force) return
    previousSize = key
    const version = ++generation
    if (previousMode !== host.dataset.euMode || flat.matches) clear()
    previousMode = host.dataset.euMode ?? ''
    if (flat.matches) return
    if (!wallpaper) {
      // Keep the proven palette on the photographic album. The ordinary
      // gallery/album use their actual flat DOM backdrop color.
      if (glass) return
      canvas.width = canvas.height = 1
      ctx!.fillStyle = win.getComputedStyle(rail).backgroundColor
      ctx!.fillRect(0, 0, 1, 1)
      const [r, g, b] = ctx!.getImageData(0, 0, 1, 1).data
      useProfile([[r, g, b]])
      return
    }
    const style = win.getComputedStyle(wallpaper)
    const svg = wallpaper.cloneNode(true) as SVGElement
    const scale = Math.min(1, 144 / Math.max(w, h))
    const width = Math.max(1, Math.round(w * scale))
    const height = Math.max(1, Math.round(h * scale))
    svg.setAttribute('width', String(width))
    svg.setAttribute('height', String(height))
    const source = new XMLSerializer().serializeToString(svg).replace(/var\((--lg-[a-d])\)/g,
      (original, property: string) => style.getPropertyValue(property).trim() || original)
    const image = new Image()
    image.onload = () => {
      if (generation !== version) return
      canvas.width = width
      canvas.height = height
      ctx!.drawImage(image, 0, 0)
      const x = side === 'rtl' ? 0 : width - 1
      const data = ctx!.getImageData(x, 0, 1, height).data
      useProfile(Array.from({ length: height }, (_, i) => [data[4 * i], data[4 * i + 1], data[4 * i + 2]]))
    }
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source)
  }

  const scene = new MutationObserver(() => layout())
  scene.observe(host, { attributes: true, attributeFilter: ['data-eu-mode', 'data-scene'] })
  const preference = () => layout(true)
  flat.addEventListener('change', preference)
  return {
    layout, update,
    dispose() {
      generation++
      clearPending()
      scene.disconnect()
      flat.removeEventListener('change', preference)
    },
  }
}
