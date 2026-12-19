/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'
import { mountSwitchWash } from './switch-wash.js'

// Mount independent surface maps and input feedback for one theme container.
let nextFilterId = 0
// A menu and its opener can live in separate theme roots. Share just the
// primary mouse drag, scoped to its document. Native release still picks the action.
const menuDrags = new WeakMap()
function menuDragTarget(drag, event) {
  const { button } = drag
  if (button) {
    if (!button.isConnected || button.getAttribute('aria-expanded') !== 'true') return null
    const box = drag.box ??= button.getBoundingClientRect()
    if (event.clientX >= box.left && event.clientX < box.right &&
      event.clientY >= box.top && event.clientY < box.bottom) return button
    if (!drag.popup) {
      const id = button.getAttribute('aria-controls')
      const menu = id && button.ownerDocument.getElementById(id)
      if (menu && menu.matches('.eu-commands')) drag.popup = menu.closest('.eu-collection-popup')
    }
  }
  const { popup } = drag
  if (!popup?.isConnected || popup.hasAttribute('data-exiting')) return null
  const row = event.target.closest?.('.eu-command')
  if (row && popup.contains(row)) return row.hasAttribute('data-disabled') ? null : row
  return popup
}

const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1
const packRGBA = littleEndian
  ? (r, g, b, a) => r | g << 8 | b << 16 | a << 24
  : (r, g, b, a) => r << 24 | g << 16 | b << 8 | a
const imageWords = (image) => new Uint32Array(
  image.data.buffer, image.data.byteOffset, image.width * image.height,
)
// Share only the last painted bitmap of each kind in this document. The
// canvases already belong to live themes. No extra pixel buffers or input
// state are retained across surfaces or after their owner unmounts.
const washTextures = new WeakMap()
const sheenTextures = new WeakMap()
let lightDither
function pointerDither() {
  if (lightDither) return lightDither
  const tile = new Float32Array(64)
  for (let j = 0; j < 64; j++) {
    let x = j % 8, y = j >> 3, v = 0
    for (let b = 0; b < 3; b++) {
      v = v * 4 + 2 * ((x & 1) ^ (y & 1)) + (y & 1)
      x >>= 1
      y >>= 1
    }
    tile[j] = (v + .5) / 64
  }
  // Tile shifts repeat every eight Bayer tiles in each direction.
  lightDither = new Float32Array(64 * 64)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const shift = ((x >> 3) * 13 + (y >> 3) * 7) & 7
      lightDither[y * 64 + x] = tile[((y + shift) & 7) * 8 + ((x + shift * 3) & 7)]
    }
  return lightDither
}
export function mountGlass(root, animate = true) {
  const document = root.ownerDocument,
    window = document.defaultView
  if (
    !window?.matchMedia ||
    (animate && (!window.ResizeObserver || !window.CanvasRenderingContext2D ||
      !document.createElement('canvas').getContext('2d')))
  )
    return
  const {
    matchMedia: media,
    CSS,
    ResizeObserver,
    MutationObserver,
    performance,
    Element,
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
  } = window
  const matchMedia = media.bind(window)
  const getComputedStyle = window.getComputedStyle.bind(window)
  const requestAnimationFrame = window.requestAnimationFrame.bind(window)
  const cancelAnimationFrame = window.cancelAnimationFrame.bind(window)
  const controller = new window.AbortController(),
    signal = controller.signal
  const cleanup = []
  function on(target, event, handler, options) {
    target.addEventListener(event, handler, {
      ...(typeof options === 'boolean' ? { capture: options } : options),
      signal,
    })
  }
  function watch(target, options, handler) {
    const observer = new MutationObserver(handler)
    observer.observe(target, options)
    cleanup.push(() => observer.disconnect())
  }
  const owns = (target) =>
    target instanceof Element && target.closest('[data-dk-theme]') === root
  // Keep the material behind the frame if a very short sheet itself has to scroll.
  if (animate) on(root, 'scroll', ({ target }) => {
    if (owns(target) && target.matches('.dk-dialog[data-variant="sheet"]')) {
      target.style.setProperty('--dk-sheet-scroll', target.scrollTop + 'px')
    }
  }, true)
  let optics, pointer
  const fine = matchMedia('(any-pointer:fine) and (any-hover:hover)')
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  const contrast = matchMedia('(prefers-contrast:more)')
  const forced = matchMedia('(forced-colors:active)')
  const opaque = matchMedia('(prefers-reduced-transparency:reduce)')
  const pageControl = '.eu-pages > :is(button,a[href])'
  const navigationControl = pageControl + ',.eu-crumbs li > :is(button,a[href]),.eu-month-header > button,.eu-column-sort'
  // One optical plane per scrollport or field. A calendar inside a
  // popover shares its lens, while an inline calendar owns its own.
  const collectionPanel = '.eu-table-frame,.eu-calendar:not(.eu-collection-popup *)'
  const collectionPlane = collectionPanel + ',.eu-date-control,.eu-collection-popup'
  const cell = '.eu-row-check,.eu-day,.eu-month-options > button,.eu-command'
  const collectionHit = cell + ',.eu-date-part[role=spinbutton],.eu-data-table tr[data-selectable]'
  const glassSelector =
    '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-button:not([data-variant=ghost]),.dk-dialog,.dk-tooltip,.eu-slider-optical-plane,.dk-switch .dk-thumb,.dk-field select,.eu-pages,' + collectionPlane
  // A cached curved surface refracts only the backdrop; foreground content stays exact.
  // It is rebuilt only after a real size change, never on pointer motion or scrolling.
  // The material stylesheet chooses an opaque surface when the browser cannot
  // evaluate the transparency preference. No SVG backdrop consumes maps there.
  if (animate && CSS?.supports('backdrop-filter', 'url("#dk-backdrop-probe")') &&
    (opaque.matches || matchMedia('(prefers-reduced-transparency:no-preference)').matches)) {
    const ns = 'http://www.w3.org/2000/svg',
      defs = document.createElementNS(ns, 'svg')
    defs.setAttribute('aria-hidden', 'true')
    defs.setAttribute('width', '0')
    defs.setAttribute('height', '0')
    defs.style.cssText = 'position:fixed;pointer-events:none;overflow:hidden'
    root.append(defs)
    cleanup.push(() => defs.remove())
    const records = new Map(),
      pressureTransitions = new Map()
    let pressureFrame = 0
    const enabled = () =>
      !opaque.matches && !forced.matches && !contrast.matches
    const profile = (u) =>
      Math.pow(
        Math.max(0, 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 4)),
        0.25,
      )
    const edgeResponse = []
    const rays = Array.from({ length: 513 }, (_, i) => {
      const u = i / 512,
        delta = 0.0001
      const low = Math.max(0, u - delta),
        high = Math.min(1, u + delta)
      const slope = (profile(high) - profile(low)) / (high - low)
      const incident = Math.atan(slope),
        refracted = Math.asin(Math.sin(incident) / 1.5)
      // Weight the rim by the curved surface normal. Background light supplies its color.
      edgeResponse.push((1 - u) * Math.pow(Math.sin(incident), 0.35))
      return (1.2 + profile(u)) * Math.tan(incident - refracted)
    })
    const rayPeak = Math.max(...rays)
    for (let i = 0; i < rays.length; i++) rays[i] /= rayPeak
    // Maps contain only encoded geometry, never a sampled backdrop or DOM.
    // Keep a small idle LRU for returning menus/dialogs. Live maps and
    // per-surface filters retain their independent bounds, blur and pressure.
    const normalMaps = new Map(), idleNormals = new Map()
    const maxIdleMaps = 24, maxIdleBytes = 512 * 1024
    let idleBytes = 0
    function takeIdleNormals(key) {
      const entry = idleNormals.get(key)
      if (!entry) return undefined
      idleNormals.delete(key)
      idleBytes -= entry.bytes
      return entry
    }
    function releaseNormals(rec) {
      const entry = rec.normals
      if (!entry) return
      rec.normals = null
      if (--entry.users !== 0) return
      normalMaps.delete(entry.key)
      if (entry.bytes > maxIdleBytes) return
      idleNormals.set(entry.key, entry)
      idleBytes += entry.bytes
      while (idleNormals.size > maxIdleMaps || idleBytes > maxIdleBytes) {
        takeIdleNormals(idleNormals.keys().next().value)
      }
    }
    const easeUnit = (value) => {
      const t = Math.max(0, Math.min(1, value))
      return t * t * (3 - 2 * t)
    }
    function renderNormals(w, h, r, cap, margin, band, sliced, volumeShift) {
      const mw = w + 2 * margin,
        mh = h + 2 * margin
      const ratio = Math.min(
          1,
          1024 / Math.max(mw, mh),
          Math.sqrt(262144 / (mw * mh)),
        ),
        cw = Math.max(2, Math.round(mw * ratio)),
        ch = Math.max(2, Math.round(mh * ratio))
      const canvas = document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const ctx = canvas.getContext('2d'),
        pixels = ctx.createImageData(cw, ch)
      // Preserve the thin rail's flat corridor. Let the surrounding backdrop
      // bend into the round shoulders with a monotonic source coordinate.
      const data = pixels.data,
        halfW = w / 2,
        halfH = h / 2,
        innerX = halfW - r,
        innerY = halfH - r,
        qxs = new Float64Array(cw),
        signs = new Int8Array(cw),
        shoulders = volumeShift ? new Float64Array(cw) : null
      for (let x = 0; x < cw; x++) {
        const px = ((x + 0.5) * mw) / cw - margin - halfW
        const abs = Math.abs(px)
        qxs[x] = abs - innerX
        signs[x] = Math.sign(px)
        if (shoulders) shoulders[x] = easeUnit(abs / (w * .215) - 1)
      }
      if (!shoulders) {
        const words = imageWords(pixels)
        // Along each straight edge the normal depends only on one axis.
        // Raster the corner pixels separately so their two-axis rounding
        // stays identical. Use the original floating coordinates on both sides.
        const xPixels = new Uint32Array(cw)
        function pixel(distance, nx, ny, i = -1, oppositeX = -1, oppositeY = -1) {
          const position = Math.max(0, Math.min(1, -distance / band)) * 512
          const index = Math.min(511, Math.floor(position)), rest = position - index
          const strength = rays[index] + (rays[index + 1] - rays[index]) * rest
          const rim = sliced
            ? Math.round(255 * (edgeResponse[index] + (edgeResponse[index + 1] - edgeResponse[index]) * rest))
            : 128
          const dx = 127 * nx * strength, dy = 127 * (ny * strength)
          const red = Math.round(128 - dx), green = Math.round(128 - dy)
          const color = packRGBA(red, green, rim, 255)
          if (i >= 0) {
            words[i] = color
            if (oppositeX >= 0) {
              const r2 = Math.round(128 + dx), g2 = Math.round(128 + dy)
              words[oppositeX] = packRGBA(r2, green, rim, 255)
              words[oppositeY] = packRGBA(red, g2, rim, 255)
              words[oppositeY + oppositeX - i] = packRGBA(r2, g2, rim, 255)
            }
          }
          return color
        }
        const mid = (cw + 1) >> 1
        function axialSpan(threshold, lo, hi) {
          // Find both bounds of the contiguous qx <= threshold region.
          let a = lo, b = mid
          while (a < b) {
            const x = (a + b) >> 1
            if (qxs[x] > threshold) a = x + 1
            else b = x
          }
          let c = mid, d = hi
          while (c < d) {
            const x = (c + d) >> 1
            if (qxs[x] > threshold) d = x
            else c = x + 1
          }
          return [a, c]
        }
        const [start, end] = axialSpan(0, 0, cw)
        for (let x = 0; x < cw; x++) xPixels[x] = pixel(qxs[x] - r, signs[x], 0)
        // At full resolution pixel centers are exactly half-integers. The four
        // corners have the same distances; only the signed normals differ.
        // Downscaled maps can have asymmetric rounding; keep both sides there.
        const reflect = cw === mw && ch === mh
        const rows = reflect ? Math.ceil(ch / 2) : ch
        for (let y = 0; y < rows; y++) {
          const py = ((y + .5) * mh) / ch - margin - halfH
          const qy = Math.abs(py) - innerY, signY = Math.sign(py), row = y * cw
          const reflectedRow = (ch - 1 - y) * cw
          const axial = pixel(qy - r, 0, signY)
          const [a, b] = qy <= 0 ? axialSpan(qy, start, end) : [start, end]
          if (qy <= 0) words.set(xPixels, row)
          words.fill(axial, row + a, row + b)
          if (reflect && reflectedRow !== row) {
            if (qy <= 0) words.set(xPixels, reflectedRow)
            words.fill(pixel(qy - r, 0, -signY), reflectedRow + a, reflectedRow + b)
          }
          if (qy <= 0) continue
          const limit = reflect ? start : cw
          for (let x = 0; x < limit; x++) {
            if (x === start) x = end
            if (x === limit) break
            const ax = qxs[x], length = Math.hypot(ax, qy)
            pixel(length - r, ax / length * signs[x], qy / length * signY,
              row + x, reflect ? row + cw - 1 - x : -1, reflectedRow + x)
          }
        }
      } else {
        let i = 0
        for (let y = 0; y < ch; y++) {
          const py = ((y + 0.5) * mh) / ch - margin - halfH,
            absY = Math.abs(py),
            qy = absY - innerY,
            ay = Math.max(0, qy),
            signY = Math.sign(py),
            beyondRail = Math.max(0, Math.min(halfH, absY) - 5),
            depth = .52 * signY * beyondRail * beyondRail / (beyondRail + 3.5),
            sideGain = 1 + .19 * easeUnit((absY - 3) / 7),
            sampleY = Math.max(-halfH, Math.min(halfH, py))
          for (let x = 0; x < cw; x++, i += 4) {
            const qx = qxs[x],
              ax = Math.max(0, qx),
              // A one-axis hypot is exactly the nonzero leg. Only the rounded
              // corners need the two-axis calculation.
              length = ax && ay ? Math.hypot(ax, ay) : ax || ay
            const distance = length + Math.min(Math.max(qx, qy), 0) - r
            const u = Math.max(0, Math.min(1, -distance / band))
            const position = u * 512,
              index = Math.min(511, Math.floor(position))
            const strength =
              rays[index] + (rays[index + 1] - rays[index]) * (position - index)
            const nx = (length ? ax / length : qx > qy ? 1 : 0) * signs[x]
            const ny = (length ? ay / length : qy >= qx ? 1 : 0) * signY
            data[i] = Math.round(128 - 127 * nx * strength * sideGain)
            const shoulder = shoulders[x]
            const vertical = (.42 * sampleY * shoulder + depth * (1 - .76 * shoulder)) / volumeShift
            // Taper the reflection at both ends of the bevel. Its color still
            // comes from the backdrop. Opposite sides reflect at a lower gain.
            const rimWidth = easeUnit((-distance - .6) / 3.6) * easeUnit((13 + distance) / 7)
            const reflection = Math.max(0, -.78 * nx - .62 * ny) + .31 * Math.max(0, .73 * nx + .68 * ny)
            data[i + 1] = Math.round(128 - 127 * vertical)
            data[i + 2] = Math.round(255 * rimWidth * (.10 + .90 * reflection))
            data[i + 3] = 255
          }
        }
      }
      ctx.putImageData(pixels, 0, 0)
      if (sliced) {
        // Nine fixed texture pieces keep corners exact as the lens stretches.
        // Resize changes SVG bounds only: no drawing, PNG encoding or image replacement.
        const starts = [0, margin + cap, margin + cap + 2],
          sizes = [margin + cap, 2, margin + cap]
        return Array.from({ length: 9 }, (_, i) => {
          const x = i % 3,
            y = Math.floor(i / 3),
            tile = document.createElement('canvas')
          tile.width = sizes[x]
          tile.height = sizes[y]
          tile
            .getContext('2d')
            .drawImage(
              canvas,
              starts[x],
              starts[y],
              sizes[x],
              sizes[y],
              0,
              0,
              sizes[x],
              sizes[y],
            )
          return tile.toDataURL()
        })
      }
      return [canvas.toDataURL()]
    }
    function updateOptics(elements) {
      if (!enabled()) return
      // Capture numeric values before writing any CSS or SVG. getComputedStyle
      // is live, so keeping the style objects would still flush for each lens.
      const measurements = []
      for (const el of elements) {
        const rec = records.get(el)
        if (!rec || !el.isConnected) continue
        const liveW = el.offsetWidth, liveH = el.offsetHeight
        if (liveW < 2 || liveH < 2) continue
        const style = getComputedStyle(el)
        const r = Math.round(Math.min(parseFloat(style.borderTopLeftRadius) || 0, liveW / 2, liveH / 2))
        const blur = parseFloat(style.getPropertyValue('--dk-glass-blur')) || 6
        measurements.push({ el, rec, liveW, liveH, r, blur })
      }
      for (const measurement of measurements) paintOptics(measurement)
    }
    function paintOptics({ el, rec, liveW, liveH, r, blur }) {
      const header = el.matches('.dk-glass-surface'),
        // A long table must never allocate a displacement map as tall as its rows.
        sliced = header || el.matches('.eu-table-frame')
      if (rec.surface !== el) {
        rec.surface.style.setProperty('--dk-picker-height', liveH + 'px')
      }
      // Preserve the short-axis curve at full resolution, even on very wide toolbars.
      const cap = sliced
        ? Math.min(
            Math.floor((Math.min(liveW, liveH) - 2) / 2),
            Math.round(r * 1.625),
          )
        : r
      const w = sliced ? 2 * cap + 2 : liveW,
        h = sliced ? 2 * cap + 2 : liveH
      const slider = el.matches('.eu-slider-optical-plane'),
        switchLens = el.matches('.dk-switch .dk-thumb'),
        margin = header ? 16 : slider ? 24 : 48
      const geometry = [sliced ? 'sliced' : slider ? 'volume' : 'full', w, h, r, margin].join(':')
      const key = geometry + ':' + blur
      if (rec.key === key) {
        sizeOptics(rec, liveW, liveH)
        return
      }
      rec.key = key
      rec.sliced = sliced
      rec.cap = cap
      rec.margin = margin
      const band = sliced
        ? cap
        : Math.min(36, Math.min(w, h) * 0.48, Math.max(12, r || 24))
      const shift = rayPeak * band * (slider ? .79 : switchLens ? .39 : 1)
      if (!rec.filter) {
        const filter = document.createElementNS(ns, 'filter')
        filter.id = 'dk-rim-' + ++nextFilterId
        filter.setAttribute('filterUnits', 'userSpaceOnUse')
        filter.setAttribute('primitiveUnits', 'userSpaceOnUse')
        filter.setAttribute('color-interpolation-filters', 'sRGB')
        // Use the original controls' light response on large lenses too. Their
        // nine-slice normal still bends the backdrop and masks light to the rim.
        // The volume lens uses one extra sample of the same scene for red.
        // This is local dispersion from the same normals, including at rest,
        // so holding, starting, and stopping never swap an optical layer.
        const spectrum = slider ? `
          <feDisplacementMap data-dk-red-wave="" in="frosted" in2="normalField" xChannelSelector="R" yChannelSelector="G" result="redWave"/>
          <feColorMatrix in="redWave" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="warmChannel"/>
          <feColorMatrix in="glassBody" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="coolChannels"/>
          <feBlend in="warmChannel" in2="coolChannels" mode="screen" result="spectral"/>
          <feComposite in="spectral" in2="glassBody" operator="in" result="lensBody"/>` : ''
        const lightResponse = `<feFuncR type="gamma" exponent="2"/><feFuncG type="gamma" exponent="2"/><feFuncB type="gamma" exponent="2"/><feFuncA type="linear" slope=".07"${header ? ' data-rim-light=""' : ''}/>`
        const volumeReflection = slider ? `
          <feColorMatrix in="normal" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="volumeRim"/>
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.8" result="ambient"/>
          <feComponentTransfer in="ambient" result="rimReflection">
            <feFuncR type="gamma" exponent=".75"/><feFuncG type="gamma" exponent=".75"/><feFuncB type="gamma" exponent=".75"/>
            <feFuncA type="linear" slope=".10" data-dk-volume-rim=""/>
          </feComponentTransfer>
          <feComposite in="rimReflection" in2="volumeRim" operator="in" result="lightScatter"/>` : ''
        filter.innerHTML = `${sliced ? Array.from({ length: 9 }, (_, i) => '<feImage result="normal' + i + '" preserveAspectRatio="none"/>').join('') + '<feMerge result="normal">' + Array.from({ length: 9 }, (_, i) => '<feMergeNode in="normal' + i + '"/>').join('') + '</feMerge>' : '<feImage result="normal" preserveAspectRatio="none"/>'}
          <feComponentTransfer in="normal" result="normalField"><feFuncR type="linear" slope="1.003937" intercept="-.003937"/><feFuncG type="linear" slope="1.003937" intercept="-.003937"/></feComponentTransfer>
          <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" data-dk-blur="" result="frosted"/>
          <feDisplacementMap in="frosted" in2="normalField" scale="${shift * 2}" xChannelSelector="R" yChannelSelector="G" result="glassBody"/>
          ${spectrum}
          ${
            header
              ? `<feColorMatrix in="normal" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="rimMask"/>
          <feGaussianBlur in="glassBody" stdDeviation="2.5" result="nearbyLight"/>
          <feComponentTransfer in="nearbyLight" result="environmentLight">${lightResponse}</feComponentTransfer>
          <feComposite in="environmentLight" in2="rimMask" operator="in" result="lightScatter"/>`
              : volumeReflection || `<feComponentTransfer in="glassBody" result="lightScatter">${lightResponse}</feComponentTransfer>`
          }
          <feBlend in="${slider ? 'lensBody' : 'glassBody'}" in2="lightScatter" mode="screen"/>`
        defs.append(filter)
        rec.filter = filter
        rec.displacement = filter.querySelector('feDisplacementMap')
        rec.redWave = filter.querySelector('[data-dk-red-wave]')
        rec.volumeRim = filter.querySelector('[data-dk-volume-rim]')
        rec.images = [...filter.querySelectorAll('feImage')]
        rec.surface.style.setProperty('--dk-glass-optics', 'url(#' + filter.id + ')')
      }
      sizeOptics(rec, liveW, liveH)
      rec.filter.dataset.bezel = band.toFixed(2)
      rec.filter.dataset.refraction = shift.toFixed(3)
      rec.filter.dataset.profile = slider ? 'volume-capsule' : 'convex-squircle'
      rec.baseScale = shift * 2
      paintPressure(rec)
      rec.filter
        .querySelector('[data-dk-blur]')
        .setAttribute('stdDeviation', blur)
      if (rec.normals?.key !== geometry) {
        releaseNormals(rec)
        let normals = normalMaps.get(geometry) ?? takeIdleNormals(geometry)
        if (!normals) {
          const images = renderNormals(w, h, r, cap, margin, band, sliced, slider ? shift : 0)
          // Budget conservatively using up to two bytes per JS string code unit.
          const bytes = images.reduce((sum, value) => sum + value.length * 2, 0)
          normals = { key: geometry, users: 0, images, bytes }
        }
        normalMaps.set(geometry, normals)
        rec.normals = normals
        normals.users++
        rec.images.forEach((image, i) => image.setAttribute('href', normals.images[i]))
      }
    }
    function paintPressure(rec) {
      const pressure = rec.pressure || 0
      const scale = rec.baseScale * (1 + 0.04 * pressure)
      rec.displacement?.setAttribute('scale', scale)
      rec.redWave?.setAttribute('scale', Math.max(0, scale - 7.1))
      rec.volumeRim?.setAttribute('slope', (.10 + .41 * pressure).toFixed(3))
    }
    function tickPressure(now) {
      pressureFrame = 0
      for (const [el, tween] of pressureTransitions) {
        const rec = records.get(el)
        if (!rec || !el.isConnected) {
          pressureTransitions.delete(el)
          continue
        }
        // A press or reversal may have started after this frame's timestamp.
        if (now < tween.start) continue
        const t = Math.min(1, (now - tween.start) / tween.duration),
          ease = 1 - Math.pow(1 - t, 3)
        rec.pressure = tween.from + (tween.to - tween.from) * ease
        paintPressure(rec)
        if (t === 1) pressureTransitions.delete(el)
      }
      if (pressureTransitions.size)
        pressureFrame = requestAnimationFrame(tickPressure)
    }
    function pressure(el, value, immediate = false) {
      const rec = records.get(el)
      if (!rec) return
      const to =
        enabled() && !reduced.matches ? Math.max(0, Math.min(1, value)) : 0
      if (immediate || !enabled() || reduced.matches) {
        pressureTransitions.delete(el)
        rec.pressure = to
        paintPressure(rec)
      } else if (Math.abs((rec.pressure || 0) - to) > 0.0001) {
        pressureTransitions.set(el, {
          from: rec.pressure || 0,
          to,
          start: performance.now(),
          duration: to ? 150 : 200,
        })
        if (!pressureFrame) pressureFrame = requestAnimationFrame(tickPressure)
      } else {
        pressureTransitions.delete(el)
        rec.pressure = to
        paintPressure(rec)
      }
      if (!pressureTransitions.size) {
        cancelAnimationFrame(pressureFrame)
        pressureFrame = 0
      }
    }
    function sizeOptics(rec, w, h) {
      if (!rec.filter || w < 2 || h < 2) return
      const margin = rec.margin || 48
      const set = (node, bounds) => {
        for (const [name, value] of Object.entries(bounds))
          if (node.getAttribute(name) !== String(value))
            node.setAttribute(name, value)
      }
      set(rec.filter, {
        x: -margin,
        y: -margin,
        width: w + margin * 2,
        height: h + margin * 2,
      })
      if (rec.sliced) {
        const r = rec.cap,
          xs = [-margin, r, w - r],
          ys = [-margin, r, h - r],
          ws = [margin + r, Math.max(0, w - 2 * r), margin + r],
          hs = [margin + r, Math.max(0, h - 2 * r), margin + r]
        rec.images.forEach((image, i) =>
          set(image, {
            x: xs[i % 3],
            y: ys[Math.floor(i / 3)],
            width: ws[i % 3],
            height: hs[Math.floor(i / 3)],
          }),
        )
      } else
        set(rec.images[0], {
          x: -margin,
          y: -margin,
          width: w + margin * 2,
          height: h + margin * 2,
        })
    }
    function cancelUpdate(el, rec) {
      const batch = rec.batch
      if (!batch) return
      batch.targets.delete(el)
      rec.batch = null
      if (!batch.targets.size) clearTimeout(batch.timer)
    }
    function schedule(elements) {
      const immediate = [], bounds = []
      const batch = { targets: new Set(), timer: 0 }
      for (const el of elements) {
        const rec = records.get(el)
        if (!rec) continue
        cancelUpdate(el, rec)
        // Recheck nine-slice corners against the new short axis. Transient
        // surfaces must also have a lens on their first visible frame.
        if (
          rec.surface !== el ||
          rec.sliced ||
          (!rec.filter && el.matches('.dk-glass-surface,.dk-tooltip,.dk-dialog,.eu-slider-optical-plane,.dk-switch .dk-thumb'))
        ) {
          immediate.push(el)
        } else {
          if (rec.filter) bounds.push({ rec, w: el.offsetWidth, h: el.offsetHeight })
          batch.targets.add(el)
          rec.batch = batch
        }
      }
      // Only the cached texture waits. Keep one deadline per delivery so a
      // continuously resizing control never postpones its neighbours.
      if (batch.targets.size) {
        batch.timer = setTimeout(() => {
          for (const el of batch.targets) records.get(el).batch = null
          updateOptics(batch.targets)
        }, 120)
      }
      if (immediate.length) updateOptics(immediate)
      for (const { rec, w, h } of bounds) sizeOptics(rec, w, h)
    }
    const observer = new ResizeObserver(entries => schedule(entries.map(entry => entry.target)))
    function register(el) {
      if (!owns(el) || records.has(el)) return
      // The native popup is not observable. Its absolute sizing element tracks the
      // scrollport, while its sticky sibling paints the lens behind the options.
      const surface = el.matches('.dk-picker-size') ? el.previousElementSibling : el
      if (!surface) return
      records.set(el, { key: '', filter: null, batch: null, surface })
      observer.observe(el)
    }
    function unregister(el) {
      const rec = records.get(el)
      if (!rec) return
      rec.surface.style.removeProperty('--dk-glass-optics')
      if (rec.surface !== el) rec.surface.style.removeProperty('--dk-picker-height')
      cancelUpdate(el, rec)
      observer.unobserve(el)
      rec.filter?.remove()
      releaseNormals(rec)
      records.delete(el)
      pressureTransitions.delete(el)
    }
    const opticsSelector = glassSelector + ',.dk-picker-size'
    root.querySelectorAll(opticsSelector).forEach(register)
    optics = { pressure }
    watch(root, { childList: true, subtree: true, attributeFilter: ['data-variant'] }, (changes) => {
      for (const change of changes) {
        // A button can keep its DOM node and focus while its material changes.
        if (change.type === 'attributes') {
          const el = change.target
          if (!el.matches('.dk-button')) continue
          if (el.matches(glassSelector)) register(el)
          else unregister(el)
          continue
        }
        for (const node of change.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(opticsSelector)) register(node)
          node.querySelectorAll(opticsSelector).forEach(register)
        }
      }
      // Adding a filter or a new control cannot detach an existing surface.
      if (!changes.some(change => change.removedNodes.length)) return
      for (const el of records.keys())
        if (!owns(el) || !root.contains(el)) unregister(el)
    })
    cleanup.push(() => {
      observer.disconnect()
      cancelAnimationFrame(pressureFrame)
      for (const [el, rec] of records) {
        cancelUpdate(el, rec)
        rec.surface.style.removeProperty('--dk-glass-optics')
        if (rec.surface !== el) rec.surface.style.removeProperty('--dk-picker-height')
      }
      records.clear()
      normalMaps.clear()
      idleNormals.clear()
      idleBytes = 0
      pressureTransitions.clear()
    })
    for (const preference of [opaque, forced, contrast])
      on(preference, 'change', () => {
        if (enabled()) schedule(records.keys())
      })
    for (const preference of [opaque, forced, contrast, reduced])
      on(preference, 'change', () => {
        for (const el of records.keys()) pressure(el, 0, true)
      })
  }
  const panelSelector = '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-dialog,.dk-tooltip,.eu-collection-popup:has(.eu-calendar),' + collectionPanel
  const hostSelector = '[data-eu-glass-host]'
  const groupSelector = '[data-eu-glass-host="group"]'
  const contentSurface = '[data-eu-glass-host="surface"]'
  const controlSelector =
    '.dk-segments>button,.dk-tab-list>button,.dk-button,.dk-field select,.dk-field input,.eu-date-control,.eu-glass-switch,' + navigationControl
  const interactiveSelector = 'button,a[href],input,select,textarea,label,[contenteditable]:not([contenteditable=false]),[role=option],[role=button],[role=tab],[role=switch],[role=radio],[role=slider],[role=checkbox],summary'
  const surfaceSelector = panelSelector + ',' + hostSelector
  const targetSelector = [controlSelector, interactiveSelector, surfaceSelector, collectionHit, collectionPlane].join(',')
  const modalSelector = 'dialog,[role=dialog],[role=alertdialog],.dk-dialog,.eu-suite-overlay-target'
  const states = new Map(),
    mirrors = new WeakMap(),
    rest = [0, 0, 1, 1]
  let gesture = null,
    motionFrame = 0,
    motionTime = 0,
    suppressClick = false
  const bound = (v, a, b) => Math.max(a, Math.min(b, v))
  const dragThreshold = 6
  const omega = 36
  const customPicker = CSS?.supports('(appearance: base-select) and selector(::picker(select))')
  function isEditing(target) {
    if (!(target instanceof Element)) return false
    return !!target.closest('input, textarea') ||
      (target instanceof HTMLElement ? target : target.parentElement)?.isContentEditable
  }
  const selectable = 'pre,blockquote,[data-eu-selectable]'
  function isStaticGestureTarget(target) {
    if (!(target instanceof Element)) return false
    if (target.closest('[data-eu-glass-static],input[readonly],textarea[readonly],.eu-scrollbar')) return true
    // A button inside copyable prose or table data still owns its press.
    return !!target.closest(selectable + ',' + interactiveSelector)?.matches(selectable)
  }
  function interactionTarget(target) {
    if (!owns(target) || isStaticGestureTarget(target) ||
      target.closest('[hidden],:disabled,[aria-disabled=true],.eu-glass-switch[data-disabled]')) return null
    // The modal menu makes its opener inert. Only a continuing press
    // can return to that same button, without forwarding any DOM event.
    if (target.closest('[inert]') && !(target === menuDrags.get(document)?.button &&
      target.isConnected && target.getAttribute('aria-expanded') === 'true')) return null
    // Use the native range for optical ownership even when its pointer-only
    // surface receives the hit. The slider never delegates to the card.
    const slider = target.closest('.eu-slider-hit')
    const hit = slider
      ? slider.parentElement.querySelector('.dk-slider-input:not(:disabled)')
      : target.closest(targetSelector)
    if (!hit || hit.closest('[aria-hidden=true],[data-exiting].eu-collection-popup')) return null
    if (hit.matches('.eu-day[data-unavailable],.eu-day[data-readonly],.eu-date-part[aria-readonly=true],.eu-row-check:has(:disabled)')) return null
    // One date field moves with its digits and trailing control, like a
    // decorated GlassField. Never stretch a clipped editing segment.
    if (hit.matches('.eu-date-part,.eu-date-open')) return hit.closest('.eu-date-control')
    if (hit.matches('.eu-row-check input')) return hit.parentElement
    // Clicking row text can select the row, but it is not a physical
    // press on the checkbox at the far end of that row.
    if (hit.matches('.eu-data-table tr[data-selectable]')) return null
    return hit
  }
  function pairedFrame(front) {
    if (!front) return null
    const mirror = front.matches('.dk-segments > button')
    const source = mirror ? front.closest('nav[data-eu-glass-link$=":selection"]') : front
    if (!source || (!mirror && !source.matches('[data-eu-glass-link$=":parent"]:is(button,a[href])'))) return null
    const track = mirror && front.parentElement
    if (track && track.parentElement?.parentElement !== source) return null
    // A selection mirror is the track's moving plane, not a third surface.
    const parent = (track || front).parentElement?.closest(surfaceSelector)
    if (!owns(parent) || !parent.matches(groupSelector + '[data-eu-glass-pair]') ||
      source.dataset.euGlassLink !== parent.dataset.euGlassPair + (mirror ? ':selection' : ':parent') ||
      parent.closest(modalSelector) !== front.closest(modalSelector) ||
      parent.closest('[inert],[hidden],[aria-hidden=true]')) return null
    return parent
  }
  function motionParts(target, point, front = interactionTarget(target), frame = point && pairedFrame(front)) {
    // Range and switch thumbs animate locally. Their controls own the gesture.
    if (!front || front.closest('.dk-slider-control, .eu-glass-switch')) return []
    const control = front.matches(controlSelector)
    // Reduced motion keeps click/drag discrimination but does not allocate spring states.
    if (!animate || reduced.matches) return control || frame ? [front] : []
    if (front.matches(cell)) return [front]
    if (front.matches('.eu-collection-popup')) return [front]
    if (front.matches('select[data-dk-picker]')) {
      const anchor = front.parentElement
      if (target.closest('option, optgroup')) return [anchor]
      // Chromium can retarget the enhanced picker padding to its select.
      if (customPicker && point && front.matches(':open')) {
        const box = front.getBoundingClientRect()
        if (point.x < box.left || point.x > box.right ||
          point.y < box.top || point.y > box.bottom) return [anchor]
      }
    }
    if (front.matches('.dk-field input')) {
      const field = front.closest(hostSelector)
      if (owns(field) && field.dataset.euGlassHost === 'field') return [field]
    }
    // The link routes the gesture, not a second transform. The material,
    // label and controls inherit the frame's pose in the same coordinate space.
    if (frame) return [frame]
    if (control || front.matches(panelSelector + ',' + groupSelector + ',' + contentSurface)) return [front]
    if (front.matches(hostSelector)) {
      // Decorative hosts that can contain fixed descendants keep their transform off the wrapper.
      const layer = front.querySelector(':scope > [data-eu-glass-layer]')
      return owns(layer) ? [layer] : []
    }
    return []
  }
  function getMotion(el) {
    if (states.has(el)) return states.get(el)
    const c = getComputedStyle(el),
      local = el.matches(cell),
      menu = el.matches('.eu-collection-popup:has(.eu-commands)'),
      panel = el.matches(panelSelector),
      row = el.matches('[role=option],.eu-command'),
      group = el.matches(groupSelector),
      large = group || el.matches('.dk-glass-surface,.dk-dialog') || el.matches(contentSurface)
    const peak = panel ? 1.008 : row ? 1.012 : 1.018,
      maxScale = panel ? 1.014 : row ? 1.022 : 1.028
    // The painted check is much smaller than its hit area. Preserve the
    // same absolute expansion at its edge as a full-size button.
    const check = el.matches('.eu-row-check') && el.querySelector('span')
    const ratio = check?.offsetWidth ? el.offsetWidth / check.offsetWidth : 1
    const state = {
      el,
      host: el.hasAttribute('data-eu-glass-layer') ? el.closest('[data-eu-glass-host]:not([aria-hidden=true])') : el,
      panel,
      local,
      // A fast hand-off to the whole menu must keep expanding even
      // when the pointer has already moved beyond the drag threshold.
      menu,
      springPull: local || menu,
      group,
      picker: el.matches('.dk-picker-anchor'),
      centered: el.matches('.dk-dialog[data-variant="dialog"]'),
      pose: [...rest],
      velocity: [0, 0, 0, 0],
      target: [...rest],
      held: false,
      inlinePose: ['translate', 'scale', 'border-top-left-radius', 'border-top-right-radius',
        'border-bottom-right-radius', 'border-bottom-left-radius']
        .filter(key => el.style.getPropertyValue(key))
        .map(key => [key, el.style.getPropertyValue(key), el.style.getPropertyPriority(key)]),
      radius: [
        'borderTopLeftRadius',
        'borderTopRightRadius',
        'borderBottomRightRadius',
        'borderBottomLeftRadius',
      ].map((k) => parseFloat(c[k]) || 0),
      pullRange: check?.offsetWidth || 55,
      peak: large ? 1 + Math.min(0.004, 6 / el.offsetWidth) : 1 + (peak - 1) * ratio,
      peakY: large ? 1 + Math.min(0.018, 6 / el.offsetHeight) : 1 + (peak - 1) * ratio,
      limit: panel && !large ? 4 : 2.5,
      maxScale: large ? 1 + Math.min(0.008, 8 / el.offsetWidth) : 1 + (maxScale - 1) * ratio,
      maxScaleY: large ? 1 + Math.min(0.03, 8 / el.offsetHeight) : 1 + (maxScale - 1) * ratio,
    }
    states.set(el, state)
    el.setAttribute('data-dk-glass-motion', '')
    return state
  }
  function dropMotion(state) {
    const { el, mirror } = state
    if (state.menu) {
      el.style.removeProperty('--eu-menu-hit')
      el.style.removeProperty('--eu-menu-face')
    }
    if (state.local) {
      el.style.removeProperty('--eu-cell-pull')
      el.style.removeProperty('--eu-cell-scale')
    } else if (state.picker) {
      el.style.removeProperty('--dk-picker-translate')
      el.style.removeProperty('--dk-picker-scale')
    } else {
      if (state.centered) {
        el.style.removeProperty('--eu-glass-drag-x')
        el.style.removeProperty('--eu-glass-drag-y')
      }
      for (const node of [el, mirrors.get(mirror) === state ? mirror : null]) {
        if (node) {
          for (const key of ['translate', 'scale', 'border-radius'])
            node.style.removeProperty(key)
        }
      }
      if (state.editingOrigin) el.style.removeProperty('transform-origin')
      // Restore caller-supplied inline geometry after the spring settles or the theme unmounts.
      for (const [key, value, priority] of state.inlinePose) el.style.setProperty(key, value, priority)
    }
    if (mirror && mirrors.get(mirror) === state) mirrors.delete(mirror)
    for (const key of [
      'data-dk-glass-motion',
      'data-dk-glass-contact',
      'data-dk-glass-dragging',
    ])
      el.removeAttribute(key)
    states.delete(el)
    pointer?.refresh(el)
  }
  function paintMotion(state) {
    const { el, pose, radius } = state,
      bend = bound((pose[0] - pose[1]) * 0.06, -0.35, 0.35)
    if (state.local) {
      // Only the painted face (including its contents) reads this pose.
      // Native hit targets and layout remain stationary.
      el.style.setProperty('--eu-cell-pull', pose[0] + 'px ' + pose[1] + 'px')
      el.style.setProperty('--eu-cell-scale', pose[2] + ' ' + pose[3])
      return
    }
    if (state.picker) {
      // The native menu is in the top layer. Move its box independently of its anchor.
      el.style.setProperty('--dk-picker-translate', pose[0] + 'px ' + pose[1] + 'px')
      el.style.setProperty('--dk-picker-scale', pose[2] + ' ' + pose[3])
      return
    }
    if (state.menu) {
      // Counter the panel's motion on the native menu hit map only.
      // Expansion must not bring an action under a stationary pointer.
      const [x, y, scale] = pose
      el.style.setProperty('--eu-menu-hit', `scale(${1 / scale}) translate(${-x}px,${-y}px)`)
      el.style.setProperty('--eu-menu-face', `translate(${x}px,${y}px) scale(${scale})`)
    }
    if (state.centered) {
      el.style.setProperty('--eu-glass-drag-x', pose[0] + 'px')
      el.style.setProperty('--eu-glass-drag-y', pose[1] + 'px')
    } else el.style.translate = pose[0] + 'px ' + pose[1] + 'px'
    el.style.scale = pose[2] + ' ' + pose[3]
    el.style.borderRadius = radius
      .map((r, i) => Math.max(0, r + (i % 2 ? -bend : bend)) + 'px')
      .join(' ')
    const next = el.matches(':is([aria-checked=true],[aria-selected=true])')
      ? el.parentElement?.querySelector(':scope>.dk-selection-pane')
      : null
    if (
      state.mirror &&
      state.mirror !== next &&
      mirrors.get(state.mirror) === state
    ) {
      for (const key of ['translate', 'scale', 'border-radius'])
        state.mirror.style.removeProperty(key)
      mirrors.delete(state.mirror)
    }
    state.mirror = next
    if (next) {
      mirrors.set(next, state)
      next.style.translate = el.style.translate
      next.style.scale = el.style.scale
      next.style.borderRadius = el.style.borderRadius
    }
    pointer?.refresh(el)
  }
  function queueMotion() {
    if (!motionFrame) {
      motionTime = performance.now()
      motionFrame = requestAnimationFrame(tickMotion)
    }
  }
  function tickMotion(now) {
    // Input runs before paint. Integrating a stale frame backwards would
    // amplify the spring instead of damping it, even on a stationary press.
    if (now < motionTime) {
      motionFrame = requestAnimationFrame(tickMotion)
      return
    }
    motionFrame = 0
    const dt = Math.min(0.05, (now - motionTime) / 1000)
    motionTime = now
    let moving = false
    const damping = 32,
      f = Math.sqrt(omega * omega - damping * damping),
      decay = Math.exp(-damping * dt),
      cos = Math.cos(f * dt),
      sin = Math.sin(f * dt)
    for (const state of [...states.values()]) {
      if (
        !state.el.isConnected ||
        state.host?.closest('[aria-hidden=true]') ||
        state.el.closest('dialog:not([open])')
      ) {
        dropMotion(state)
        continue
      }
      if (!state.springPull && gesture?.dragged && gesture.parts.includes(state)) continue
      let active = false
      for (let i = 0; i < 4; i++) {
        const error = state.pose[i] - state.target[i],
          v = state.velocity[i]
        state.pose[i] =
          state.target[i] +
          decay * (error * cos + ((v + damping * error) / f) * sin)
        state.velocity[i] =
          decay * (v * cos - ((damping * v + omega * omega * error) / f) * sin)
        if (
          Math.abs(state.pose[i] - state.target[i]) >
            (i > 1 ? 0.00003 : 0.01) ||
          Math.abs(state.velocity[i]) > (i > 1 ? 0.0008 : 0.15)
        )
          active = true
      }
      paintMotion(state)
      if (active) moving = true
      else if (state.held) {
        state.pose = [...state.target]
        state.velocity.fill(0)
        paintMotion(state)
      } else dropMotion(state)
    }
    if (moving) motionFrame = requestAnimationFrame(tickMotion)
  }
  // Down and up can both arrive before the first paint. Carry that missing
  // movement into the return spring. Fade the boost to zero by half travel
  // and never slow a press already moving under its own momentum.
  function finishButtonTap({ el, local, pose, peak, velocity }, g, event) {
    if (!local && !el.matches(':is(.dk-button,' + navigationControl + '):not(:disabled,[aria-disabled="true"],[data-pending])')) return
    const overButton = g.type === 'keyboard'
      ? el.matches(':focus')
      : event?.target instanceof window.Node && el.contains(event.target)
    if (!local && !overButton) return
    const remaining = peak - 1 - 2 * Math.max(0, pose[2] - 1)
    if (remaining <= 0) return
    const speed = omega * remaining
    velocity[2] = Math.max(velocity[2], speed)
    velocity[3] = Math.max(velocity[3], speed)
  }
  function endMotion(event, cancelled = false) {
    const g = gesture
    if (
      !g ||
      (event && event.pointerId !== undefined && event.pointerId !== g.id)
    )
      return
    gesture = null
    if (!g.native && (g.dragged || (cancelled && g.moved))) suppressClick = true
    for (const state of g.parts) {
      state.held = false
      state.target = [...rest]
      state.el.removeAttribute('data-dk-glass-contact')
      state.el.removeAttribute('data-dk-glass-dragging')
      if (cancelled || performance.now() - g.last > 90) state.velocity.fill(0)
      if (!cancelled && !g.moved && (!g.native || state.local) && !g.linked) finishButtonTap(state, g, event)
    }
    if (typeof g.id === 'number' && g.capture.hasPointerCapture?.(g.id))
      g.capture.releasePointerCapture(g.id)
    if (g.parts.length) queueMotion()
  }
  function clearMotion(container) {
    if (
      gesture &&
      (!container || gesture.parts.some((s) => container.contains(s.el)))
    ) {
      const g = gesture
      gesture = null
      if (g.dragged && !g.native) suppressClick = true
      if (typeof g.id === 'number' && g.capture.hasPointerCapture?.(g.id))
        g.capture.releasePointerCapture(g.id)
      for (const state of g.parts) dropMotion(state)
    }
    for (const state of [...states.values()])
      if (!container || container.contains(state.el)) dropMotion(state)
    if (!states.size) {
      cancelAnimationFrame(motionFrame)
      motionFrame = 0
    }
  }
  function anchorEditor(state, editor, x, y) {
    const { el, pose } = state
    const box = el.getBoundingClientRect()
    const field = el === editor ? box : editor.getBoundingClientRect()
    const style = getComputedStyle(editor)
    const scale = field.width / editor.offsetWidth
    const inset = side => (parseFloat(style['padding' + side]) + parseFloat(style['border' + side + 'Width'])) * scale
    // Embedded decorations and padding remain freely draggable.
    if (x < field.left + inset('Left') || x > field.right - inset('Right')) return false
    // Keep the text under the down point still while its material expands.
    if (!state.editingOrigin && el.style.transformOrigin)
      state.inlinePose.push(['transform-origin', el.style.transformOrigin, el.style.getPropertyPriority('transform-origin')])
    el.style.transformOrigin = ((x - box.left) / box.width * 100) + '% ' + ((y - box.top) / box.height * 100) + '%'
    state.editingOrigin = true
    if (pose[2] !== 1 || pose[3] !== 1) {
      // If this catches a returning spring, changing its origin must not move the field.
      const moved = el.getBoundingClientRect()
      pose[0] += box.left - moved.left
      pose[1] += box.top - moved.top
      el.style.translate = pose[0] + 'px ' + pose[1] + 'px'
    }
    return true
  }
  function beginMotion(target, id, type, x, y) {
    const point = type === 'keyboard' ? null : { x, y }
    const front = interactionTarget(target)
    const frame = point && pairedFrame(front)
    const parts = motionParts(target, point, front, frame)
    if (!parts.length) return
    if (gesture) endMotion(null, true)
    // Native selection, links and scrollable panel contents keep ownership
    // of the gesture. They can still pull the spring without a pointer capture.
    const group = parts[0].matches(groupSelector)
    const menuTrigger = type === 'mouse' && target.closest('button:is([aria-haspopup="true"],[aria-haspopup="menu"])')
    const native = !!menuTrigger || front.matches(cell) || parts[0].matches(collectionPlane) || !owns(target) || (!group && (isEditing(target) || !!target.closest('a[href],[contenteditable=true]')
      || parts.some(el => el.matches('.dk-dialog,.dk-tooltip,[data-eu-glass-layer]') || el.matches(contentSurface))))
    // Reduced motion still distinguishes a drag from a click, without creating a spring.
    const records = animate && !reduced.matches ? parts.map(getMotion) : []
    const editor = type === 'mouse' && records.length === 1 && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
      && target.selectionStart !== null ? target : null
    const anchored = editor && anchorEditor(records[0], editor, x, y)
    // Capture a button drag on the enclosing frame. The original control then
    // gets a real press cancellation, including on devices that keep pointerup.
    const buttonFrame = !native && target.closest('button,a[href]')?.parentElement
    gesture = {
      editor: anchored && editor.value ? editor : null,
      menuTarget: menuTrigger || (front.matches('.eu-command,.eu-collection-popup:has(.eu-commands)') ? front : null),
      id,
      type,
      x,
      y,
      last: performance.now(),
      parts: records,
      linked: Boolean(frame),
      native,
      dragged: false,
      moved: false,
      capture: group ? parts[0] : buttonFrame || parts.at(-1),
    }
    for (const s of records) {
      s.held = true
      s.target = [s.springPull ? 0 : s.pose[0], s.springPull ? 0 : s.pose[1], s.peak, s.peakY]
      s.el.setAttribute('data-dk-glass-contact', '')
    }
    if (records.length) queueMotion()
  }
  // React Aria's portalled controls stop the bubbling press at their Portal.
  // Observe the native contact before that boundary; activation stays with the control.
  on(root, 'pointerdown', (event) => {
    if (!owns(event.target)) return
    if (!event.isPrimary || event.button !== 0) return
    if (gesture && gesture.id !== 'keyboard' && gesture.id !== event.pointerId) return
    if (gesture) endMotion(null, true)
    suppressClick = false
    beginMotion(
      event.target,
      event.pointerId,
      event.pointerType,
      event.clientX,
      event.clientY,
    )
    const target = gesture?.menuTarget
    if (event.pointerType === 'mouse' && target) {
      const button = target.matches('button') ? target : null
      menuDrags.set(document, {
        id: event.pointerId,
        button,
        box: button?.getBoundingClientRect(),
        popup: button ? null : target.closest('.eu-collection-popup'),
      })
    }
  }, { capture: true, passive: true })
  if (animate) on(root, 'mousedown', (event) => {
    const tip = event.target.closest?.('.dk-tooltip')
    // Pressing a keyboard-opened tip would blur its trigger and dismiss it mid-drag.
    if (event.button === 0 && owns(tip) && document.activeElement
      ?.getAttribute('aria-describedby')?.split(/\s+/).includes(tip.id)) event.preventDefault()
  })
  function moveMotion(event, id) {
    const g = gesture
    if (!g || g.id !== id) return
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y
    if (!g.dragged) {
      if (Math.hypot(dx, dy) <= dragThreshold) return
      g.moved = true
      if (g.type === 'touch' && Math.abs(dy) > Math.abs(dx)) {
        endMotion(event, true)
        return
      }
      g.dragged = true
      if (!g.native) g.capture.setPointerCapture(g.id)
      for (const s of g.parts) {
        s.base = s.springPull ? rest : [...s.pose]
        s.el.setAttribute('data-dk-glass-dragging', '')
      }
    }
    // Moving an editable plane before its native selection starts can displace
    // the anchor in Chromium. Keep its press shape, then let the drag follow.
    if (g.editor) {
      if (g.editor.selectionStart === g.editor.selectionEnd) return
      g.editor = null
    }
    const now = performance.now(),
      dt = bound((now - g.last) / 1000, 0.008, 0.05)
    g.last = now
    for (const s of g.parts) {
      const rubber = (v) =>
        s.limit *
        Math.tanh((Math.sign(v) * Math.max(0, Math.abs(v) - dragThreshold)) / s.pullRange)
      const x = bound(s.base[0] + rubber(dx), -s.limit, s.limit),
        y = bound(s.base[1] + rubber(dy), -s.limit, s.limit)
      if (s.springPull) {
        // A drag may cross a row before the first spring frame. Keep
        // advancing toward the pressed size even while the finger moves.
        s.target = [x, y, s.peak, s.peakY]
        queueMotion()
        continue
      }
      // Pulling a linked control deforms the frame; its descendants inherit
      // that exact scale and translation rather than adding a local spring.
      const next = s.group && !g.linked ? [x, y, s.base[2], s.base[3]] : [
        x,
        y,
        bound(
          s.base[2] + Math.abs(x) * 0.001 - Math.abs(y) * 0.00015,
          1,
          s.maxScale,
        ),
        bound(
          s.base[3] + Math.abs(y) * 0.001 - Math.abs(x) * 0.00015,
          1,
          s.maxScaleY,
        ),
      ]
      s.velocity = next.map((v, i) =>
        bound((v - s.pose[i]) / dt, i > 1 ? -0.08 : -24, i > 1 ? 0.08 : 24),
      )
      s.pose = next
      paintMotion(s)
    }
  }
  function clearMenuDrag(event) {
    if (!event || menuDrags.get(document)?.id === event.pointerId) menuDrags.delete(document)
  }
  on(window, 'pointermove', (event) => {
    if (pointerPressInterrupted(event, window)) {
      clearMenuDrag(event)
      endMotion(event, true)
      return
    }
    const drag = menuDrags.get(document)
    if (drag?.id === event.pointerId && event.buttons === 1 && event.isPrimary) {
      const next = menuDragTarget(drag, event)
      if (next !== gesture?.menuTarget) {
        if (gesture?.menuTarget) endMotion(event, true)
        if (next && owns(next)) {
          let x = event.clientX, y = event.clientY
          // Start the pull at the crossed edge, even if a fast move
          // skipped the padding. Read geometry only on hand-off.
          if (next === drag.popup) {
            const rect = next.getBoundingClientRect()
            x = bound(x, rect.left, rect.right)
            y = bound(y, rect.top, rect.bottom)
          }
          beginMotion(next, event.pointerId, event.pointerType, x, y)
        }
      }
    }
    moveMotion(event, event.pointerId)
  }, { passive: true, capture: true })
  on(window, 'pointerout', (event) => {
    if (pointerLeftViewport(event, window)) {
      clearMenuDrag(event)
      endMotion(event, true)
    }
  }, { passive: true, capture: true })
  // A portalled child can consume the release as well as the initial press.
  on(window, 'pointerup', event => {
    clearMenuDrag(event)
    endMotion(event)
  }, { capture: true, passive: true })
  on(window, 'pointercancel', (event) => {
    clearMenuDrag(event)
    const g = gesture
    if (g?.id === event.pointerId && g.type === 'touch' && g.dragged && !g.parts.some(s => s.local)) {
      // Chromium can cancel a horizontal pointer even on a page that only
      // scrolls vertically. Keep the spring tracking the touch until a real pan.
      g.touchPan = true
      g.native = true
      if (g.capture.matches(groupSelector)) g.panOrigin = { x: window.scrollX, y: window.scrollY }
    } else endMotion(event, true)
  }, { capture: true, passive: true })
  on(window, 'touchmove', (event) => {
    if (!gesture?.touchPan) return
    if (event.touches.length === 1) moveMotion(event.touches[0], gesture.id)
    else endMotion(null, true)
  }, { passive: true })
  on(window, 'scroll', (event) => {
    // Focusing a portalled action can scroll the opener mid-drag.
    const drag = menuDrags.get(document)
    if (drag?.button && owns(drag.button)) drag.box = null
    if (!gesture?.touchPan) return
    const origin = gesture.panOrigin
    // Reversing a horizontal island drag can nudge the document at its scroll boundary.
    // Measure from the handoff so a real pan still releases the spring, even in small steps.
    if (origin && event.target === document &&
      Math.hypot(window.scrollX - origin.x, window.scrollY - origin.y) <= dragThreshold) return
    endMotion(null, true)
  }, { passive: true, capture: true })
  on(window, 'touchend', () => { if (gesture?.touchPan) endMotion() }, { passive: true })
  on(window, 'touchcancel', () => { if (gesture?.touchPan) endMotion(null, true) }, { passive: true })
  on(
    root,
    'lostpointercapture',
    (event) => {
      if (gesture?.capture === event.target && !gesture.touchPan) endMotion(event, true)
    },
    true,
  )
  on(
    root,
    'click',
    (event) => {
      if (owns(event.target) && suppressClick && event.detail > 0) {
        event.preventDefault()
        event.stopImmediatePropagation()
        suppressClick = false
      }
    },
    true,
  )
  on(root, 'dragstart', (event) => {
    if (
      motionParts(event.target, { x: event.clientX, y: event.clientY }).length &&
      !isEditing(event.target) && !gesture?.native
    )
      event.preventDefault()
  })
  on(window, 'blur', () => { clearMenuDrag(); endMotion(null, true) })
  signal.addEventListener('abort', () => {
    const drag = menuDrags.get(document)
    if (drag && (owns(drag.button) || owns(drag.popup))) clearMenuDrag()
  })
  if (!animate) return () => {
    controller.abort()
    clearMotion()
  }
  on(root, 'close', (event) => clearMotion(event.target), true)
  on(window, 'resize', () => clearMotion())
  on(document, 'visibilitychange', () => {
    if (document.hidden) clearMotion()
  })
  on(reduced, 'change', () => clearMotion())
  let switchWash
  watch(root, { childList: true, subtree: true }, (changes) => {
    switchWash?.update(changes)
    if (!changes.some((change) => change.removedNodes.length)) return
    pointer?.prune()
    if (!states.size) return
    if (gesture?.parts.some((s) => !s.el.isConnected)) clearMotion()
    else
      for (const state of [...states.values()])
        if (!state.el.isConnected) dropMotion(state)
  })
  const host = document.createElement('div')
  host.className = 'dk-light-overlay'
  host.setAttribute('aria-hidden', 'true')
  if ('showPopover' in host) host.setAttribute('popover', 'manual')
  host.innerHTML =
    '<div class="dk-light-wash"><canvas aria-hidden="true"></canvas></div><div class="dk-light-clip"><canvas class="dk-light-sheen" aria-hidden="true"></canvas><canvas class="dk-light-spread" aria-hidden="true"></canvas></div>'
  root.append(host)
  const wash = host.children[0],
    base = wash.firstElementChild,
    glass = host.children[1]
  const sheen = glass.children[0],
    spread = glass.children[1]
  const washSize = 640
  switchWash = mountSwitchWash(root, wash, washSize, owns, queue)
  if (switchWash) cleanup.push(switchWash.dispose)
  let point = null,
    activeTarget = null,
    material = null,
    pulseTarget = null,
    modal = null
  let frame = 0,
    mouse = false
  let wave = null,
    contact = null
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const lightAllowed = () =>
    !document.hidden && !reduced.matches && !forced.matches && !contrast.matches && !opaque.matches

  function smoothEnd(r, start, end) {
    const t = clamp((r - start) / (end - start), 0, 1)
    return 1 - t * t * t * (t * (t * 6 - 15) + 10)
  }
  cleanup.push(() => {
    if (washTextures.get(document)?.canvas === base) washTextures.delete(document)
    if (sheenTextures.get(document)?.canvas === sheen) sheenTextures.delete(document)
  })
  let textureKey = '', washKey = ''
  function buildTextures() {
    const dark = root.dataset.dkMode === 'dark',
      dpr = Math.min(2, window.devicePixelRatio || 1)
    const key = dark + ':' + dpr
    // Keyboard and touch still get a press ripple. Only a visible mouse
    // pointer needs the larger ambient texture, even after a mode change.
    const needsWash = mouse && fine.matches && point && washKey !== key
    if (!needsWash && key === textureKey) return
    const dither = pointerDither()
    function paint(canvas, cssSize, profile, color, transparentRadius) {
      const size = Math.round(cssSize * dpr),
        half = size / 2
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      const textures = canvas === base ? washTextures : sheenTextures
      const previous = textures.get(document)
      textures.set(document, { canvas, key })
      if (previous?.key === key && previous.canvas !== canvas && previous.canvas.isConnected) {
        ctx.drawImage(previous.canvas, 0, 0)
        return
      }
      const image = ctx.createImageData(size, size)
      // The radial profile is symmetric across both axes and the diagonal.
      // Only evaluate each radius once; dithering still uses the exact pixel.
      const foldedSize = Math.ceil(size / 2)
      const alpha = new Float64Array(foldedSize * (foldedSize + 1) / 2)
      const starts = new Uint16Array(foldedSize)
      const fold = new Uint16Array(size), triangle = new Uint32Array(size)
      // At this radius even the maximum profile alpha plus the brightest
      // dither is below one byte. Keep the original RGB for zero-alpha pixels.
      const cutoffSq = transparentRadius * transparentRadius
      for (let y = 0; y < foldedSize; y++) {
        const dy = (y + .5 - half) / dpr, dySq = dy * dy, row = y * (y + 1) / 2
        starts[y] = dySq >= cutoffSq
          ? foldedSize
          : Math.max(0, Math.floor(half - .5 - dpr * Math.sqrt(cutoffSq - dySq)))
        for (let x = starts[y]; x <= y; x++) {
          const dx = (x + .5 - half) / dpr
          alpha[row + x] = 255 * profile(Math.hypot(dx, dy))
        }
      }
      for (let x = 0; x < size; x++) {
        fold[x] = Math.min(x, size - 1 - x)
        triangle[x] = fold[x] * (fold[x] + 1) / 2
      }
      const rgba = imageWords(image)
      const rgb = packRGBA(color[0], color[1], color[2], 0)
      const alphaShift = littleEndian ? 24 : 0
      for (let y = 0; y < size; y++) {
        const fy = fold[y], first = starts[fy], rowStart = y * size
        const rowEnd = rowStart + size, outerEnd = size - first
        if (first >= outerEnd) {
          rgba.fill(rgb, rowStart, rowEnd)
          continue
        }
        rgba.fill(rgb, rowStart, rowStart + first)
        const row = triangle[y], ditherRow = (y & 63) * 64
        for (let x = first; x < outerEnd; x++) {
          const fx = fold[x]
          const opacity = alpha[fx <= fy ? row + fx : triangle[x] + fy]
          rgba[rowStart + x] = rgb | Math.floor(opacity + dither[ditherRow + (x & 63)]) << alphaShift
        }
        rgba.fill(rgb, rowStart + outerEnd, rowEnd)
      }
      ctx.putImageData(image, 0, 0)
    }
    if (needsWash) {
      paint(
        base,
        washSize,
        (r) =>
          (dark ? 0.042 : 0.032) *
          Math.exp((-r * r) / (2 * 78 * 78)) *
          smoothEnd(r, 230, 310),
        dark ? [214, 228, 247] : [255, 255, 255],
        278,
      )
      washKey = key
    }
    if (key === textureKey) return
    textureKey = key
    paint(
      sheen,
      400,
      (r) =>
        ((dark ? 0.034 : 0.024) * Math.exp((-r * r) / (2 * 27 * 27)) +
          (dark ? 0.025 : 0.017) * Math.exp((-r * r) / (2 * 64 * 64))) *
        smoothEnd(r, 140, 195),
      [235, 244, 255],
      184,
    )
    spread.width = sheen.width
    spread.height = sheen.height
    spread.getContext('2d').drawImage(sheen, 0, 0)
  }
  watch(
    root,
    { attributes: true, attributeFilter: ['data-dk-mode'] },
    () => { if (point || contact) queue() },
  )
  function lift(target) {
    const next = target?.closest('dialog[open],[role=dialog]') || null
    if (
      host.showPopover &&
      (next !== modal || !host.matches(':popover-open'))
    ) {
      if (host.matches(':popover-open')) host.hidePopover()
      host.showPopover()
    }
    modal = next
  }
  function placeGlass(target, x, y, pressed = false) {
    if (!target?.isConnected) {
      glass.removeAttribute('data-on')
      return
    }
    const r = target.getBoundingClientRect()
    Object.assign(glass.style, {
      translate: r.left + 'px ' + r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
      borderRadius: getComputedStyle(target).borderRadius,
    })
    sheen.style.translate = (x - r.left) + 'px ' + (y - r.top) + 'px'
    // The shared selection pane owns the highlight from press through
    // selection. Keep the lens physics and ambient light independent.
    const choice = target.matches('.dk-segments > button,.dk-tab-list > button,[role=group] > .dk-button[aria-pressed]')
      || (target.matches(pageControl) && target.querySelector('.eu-page-number') !== null)
    const covered = choice && (pressed || target.matches('[aria-selected=true],[aria-checked=true],[aria-pressed=true],[aria-current=page]'))
    glass.toggleAttribute('data-covered', covered)
    glass.setAttribute('data-on', '')
    return r
  }
  function locateSpread(r, x, y) {
    spread.style.translate = (x - r.left) + 'px ' + (y - r.top) + 'px'
  }
  function opticalPlane(surface) {
    // One track refracts the backdrop. Each page keeps its own spring.
    if (surface?.matches(pageControl)) return surface.parentElement
    if (surface?.matches('.eu-column-sort,.eu-month-header > button')) return surface.closest(collectionPlane)
    return surface?.matches('.dk-slider-thumb') ? surface.firstElementChild : surface
  }
  function lightSurface(target) {
    const front = interactionTarget(target)
    if (!front || target.closest('option, optgroup, .eu-glass-switch')) return null
    // Menu drag selection already hands pressure between commands. Clip
    // the moving light to the panel, not the item where the drag began.
    if (front.matches(collectionHit)) return front.closest(collectionPlane)
    if (front.matches('.dk-slider-input')) return front.parentElement.querySelector('.dk-slider-thumb')
    if (front.matches(glassSelector + ',.dk-button,.dk-segments>button,.dk-tab-list>button,.dk-field input,' + navigationControl)) return front
    if (!front.matches(hostSelector)) return null
    return front.querySelector(':scope > [data-eu-glass-layer], :scope > [data-eu-glass-decoration] > [data-eu-glass-layer]')
  }
  function drawLight() {
    frame = 0
    const pos = contact || point
    if (!pos || !lightAllowed()) {
      host.removeAttribute('data-on')
      return
    }
    activeTarget = document.elementFromPoint(pos.x, pos.y) || contact?.surface
    if (!activeTarget) return
    if (!contact && !owns(activeTarget)) {
      host.removeAttribute('data-on')
      glass.removeAttribute('data-on')
      material = null
      return
    }
    buildTextures()
    lift(activeTarget)
    if (mouse && fine.matches && point) {
      switchWash?.paint(point, modal)
      wash.style.transform =
        'translate3d(' + point.x + 'px,' + point.y + 'px,0)'
      host.setAttribute('data-on', '')
    } else host.removeAttribute('data-on')
    const next = contact?.surface || lightSurface(activeTarget)
    if (next !== material && wave && next !== pulseTarget) {
      wave.cancel()
      wave = null
      pulseTarget = null
    }
    material = next
    if (material) {
      const bounds = placeGlass(material, pos.x, pos.y, !!contact)
      if (contact && bounds) locateSpread(bounds, pos.x, pos.y)
    } else glass.removeAttribute('data-on')
  }
  function queue() {
    if (
      (contact || (point && mouse && fine.matches)) &&
      lightAllowed() &&
      !frame
    )
      frame = requestAnimationFrame(drawLight)
  }
  function clear() {
    optics?.pressure(opticalPlane(contact?.surface || pulseTarget), 0, true)
    cancelAnimationFrame(frame)
    frame = 0
    point = null
    activeTarget = null
    material = null
    contact = null
    wave?.cancel()
    wave = null
    pulseTarget = null
    host.removeAttribute('data-on')
    glass.removeAttribute('data-on')
  }
  function prepare(target, x, y) {
    const surface = lightSurface(target)
    if (!lightAllowed() || !surface) return null
    if (x == null || y == null) {
      const r = target.getBoundingClientRect()
      x ??= r.left + r.width / 2
      y ??= r.top + r.height / 2
    }
    buildTextures()
    lift(target)
    const bounds = placeGlass(surface, x, y, true)
    if (!bounds) return null
    locateSpread(bounds, x, y)
    pulseTarget = surface
    return { surface, x, y }
  }
  function press(target, x, y, id = 'keyboard') {
    const next = prepare(target, x, y)
    if (!next) return
    if (contact?.surface !== next.surface)
      optics?.pressure(opticalPlane(contact?.surface || pulseTarget), 0)
    optics?.pressure(opticalPlane(next.surface), 1)
    const state = getComputedStyle(spread),
      opacity = Number(state.opacity),
      transform = state.transform
    wave?.cancel()
    contact = { ...next, id }
    material = next.surface
    wave = spread.animate?.(
      [
        {
          transform:
            opacity > 0.01 ? transform : 'translate(-50%,-50%) scale(.42)',
          opacity,
        },
        { transform: 'translate(-50%,-50%) scale(.88)', opacity: 1 },
      ],
      { duration: 160, easing: 'ease-out', fill: 'forwards' },
    )
    if (wave) wave.onfinish = queue
    queue()
  }
  function release(event) {
    if (!contact || (event && contact.id !== event.pointerId)) return
    optics?.pressure(opticalPlane(contact.surface), 0)
    const state = getComputedStyle(spread),
      from = { transform: state.transform, opacity: state.opacity }
    contact = null
    wave?.cancel()
    if (!lightAllowed()) {
      clear()
      return
    }
    const surface = pulseTarget
    wave = spread.animate?.(
      [from, { transform: 'translate(-50%,-50%) scale(1.2)', opacity: 0 }],
      { duration: 260, easing: 'ease-out' },
    )
    function finish() {
      wave = null
      pulseTarget = null
      if (!point || !mouse) {
        glass.removeAttribute('data-on')
        material = null
      }
    }
    if (wave) wave.onfinish = finish
    else finish()
    if (!surface?.isConnected) clear()
    else queue()
  }
  // The cursor is native. Only the material light follows page input.
  on(
    document,
    'pointermove',
    (event) => {
      if (contact && contact.id === event.pointerId && pointerPressInterrupted(event, window)) clear()
      // A command and the surrounding panel share one optical plane.
      // Keep its pressure through a crossing, including outside the panel.
      if (menuDrags.get(document)?.id === event.pointerId) {
        const target = gesture?.menuTarget
        const surface = target?.closest('.eu-collection-popup') || target
        if (surface && contact?.surface !== surface) press(surface, event.clientX, event.clientY, event.pointerId)
        else if (!surface && contact?.id === event.pointerId) release(event)
      }
      if (contact && contact.id === event.pointerId) {
        contact.x = event.clientX
        contact.y = event.clientY
        queue()
      }
      if (event.pointerType !== 'mouse' || !fine.matches) return
      if (!owns(event.target) && !contact) {
        if (point) clear()
        return
      }
      mouse = true
      point = { x: event.clientX, y: event.clientY }
      queue()
    },
    { passive: true },
  )
  on(
    root,
    'pointerdown',
    (event) => {
      if (!event.isPrimary || !owns(event.target) || (contact && contact.id !== event.pointerId)) return
      if (event.pointerType === 'mouse') {
        mouse = true
        point = { x: event.clientX, y: event.clientY }
        activeTarget = event.target
        queue()
      } else {
        mouse = false
        clear()
      }
      if (event.button === 0)
        press(event.target, event.clientX, event.clientY, event.pointerId)
    },
    { capture: true, passive: true },
  )
  on(window, 'pointerout', (event) => {
    if ((!contact || contact.id === event.pointerId) && pointerLeftViewport(event, window)) clear()
  }, { capture: true, passive: true })
  on(window, 'lostpointercapture', event => {
    if (contact?.id === event.pointerId && event.pointerType !== 'touch') release(event)
  }, { capture: true, passive: true })
  on(window, 'pointerup', release, { capture: true, passive: true })
  on(window, 'pointercancel', (event) => {
    if (!contact || contact.id === event.pointerId) clear()
  }, { capture: true, passive: true })
  on(
    window,
    'keyup',
    (event) => {
      if (gesture?.id === 'keyboard' && ['Enter', ' '].includes(event.key)) endMotion()
      if (contact?.id === 'keyboard') release()
    },
    { capture: true, passive: true },
  )
  on(root, 'pointerleave', (event) => {
    if (!contact || contact.id === event.pointerId) clear()
  }, { passive: true })
  on(window, 'blur', () => clear())
  on(document, 'visibilitychange', () => {
    if (document.hidden) clear()
  })
  on(
    root,
    'keydown',
    (event) => {
      if (event.repeat) return
      clear()
      if (!['Enter', ' '].includes(event.key) ||
        (isEditing(event.target) && !event.target.matches('input[role=switch],.eu-row-check input'))) return
      const target = event.target.closest(controlSelector + ',' + cell)
      if (!owns(target)) return
      beginMotion(event.target, 'keyboard', 'keyboard', 0, 0)
      if (gesture) press(target)
    },
    true,
  )
  on(document, 'scroll', () => {
    switchWash?.invalidate()
    queue()
  }, { capture: true, passive: true })
  function refreshWashAfterLayout(event) {
    if ((event.propertyName === 'transform' || event.propertyName === 'translate') &&
      event.target.matches('.dk-dialog,[data-eu-glass-host]')) switchWash?.refresh(event.target)
  }
  on(root, 'transitionend', refreshWashAfterLayout)
  on(root, 'transitioncancel', refreshWashAfterLayout)
  on(
    root,
    'toggle',
    (event) => {
      if (event.target.matches('dialog')) clear()
    },
    true,
  )
  on(window, 'resize', () => {
    clear()
    switchWash?.invalidate()
  })
  for (const preference of [fine, reduced, contrast, forced, opaque])
    on(preference, 'change', () => {
      clear()
    })
  pointer = {
    prune: () => {
      if ((activeTarget && !activeTarget.isConnected) || (pulseTarget && !pulseTarget.isConnected)) clear()
    },
    refresh: (target) => {
      switchWash?.refresh(target)
      if (target?.contains(activeTarget) || target === contact?.surface) queue()
    },
  }
  return () => {
    controller.abort()
    clearMotion()
    clear()
    for (const dispose of cleanup) dispose()
    host.remove()
  }
}
