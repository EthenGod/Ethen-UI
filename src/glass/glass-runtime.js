/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */

import { pointerLeftViewport, pointerPressInterrupted, pressRegion } from '../lib/pointer-boundary.js'
import { menuDrags, subscribeDragMoves, subscribePointerMoves } from './pointer-moves.js'
import { imageWords, littleEndian, packRGBA, peakRefraction, renderNormals } from './glass-raster.js'
import { normalMapsFor } from './normal-maps.js'
import { mountSwitchWash } from './switch-wash.js'
import { glassMedia } from './glass-media.js'
import { surfaceChanges } from './surface-changes.js'

// Mount independent surface maps and input feedback for one theme container.
let nextFilterId = 0
// Share only live light canvases, never a background or an input state.
// A temporary overlay or a different mode must not evict the page's source.
const lightTextures = new WeakMap()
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
    CSS,
    ResizeObserver,
    MutationObserver,
    performance,
    Element,
    HTMLElement,
    HTMLInputElement,
    HTMLTextAreaElement,
  } = window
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
  const { fine, reduced, contrast, forced, opaque, transparent } = animate ? glassMedia(document) : {}
  const pageControl = '.eu-pages > :is(button,a[href])'
  const navigationControl = pageControl + ',.eu-crumbs li > :is(button,a[href]),.eu-month-header > button,.eu-column-sort'
  // One optical plane per scrollport or field. A calendar inside a
  // popover shares its lens, while an inline calendar owns its own.
  const collectionPanel = '.eu-sidebar,.eu-command-palette,.eu-toggle-group,.eu-table-frame,.eu-calendar:not(.eu-collection-popup *)'
  const collectionPlane = collectionPanel + ',.eu-date-control,.eu-collection-popup'
  const cell = '.eu-row-check,.eu-day,.eu-month-options > button,.eu-command'
  const collectionHit = cell + ',.eu-date-part[role=spinbutton],.eu-data-table tr[data-selectable]'
  const wells = '.eu-textarea-frame,.eu-scroll-frame.eu-scroll-fade'
  const checkFace = '.eu-glass-checkbox .eu-row-check > span'
  const localLens = [wells, checkFace, '.eu-textarea-meter', '.eu-toast-surface'].join(',')
  const glassSelector =
    '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-button:not([data-variant=ghost]),.dk-dialog,.dk-tooltip,.eu-slider-optical-plane,.dk-switch .dk-thumb,.dk-field select,.eu-pages,' + collectionPlane + ',' + localLens
  // A cached curved surface refracts only the backdrop; foreground content stays exact.
  // It is rebuilt only after a real size change, never on pointer motion or scrolling.
  // The material stylesheet chooses an opaque surface when the browser cannot
  // evaluate the transparency preference. No SVG backdrop consumes maps there.
  if (animate && CSS?.supports('backdrop-filter', 'url("#dk-backdrop-probe")') &&
    (opaque.matches || transparent.matches)) {
    // Group the non-rendering resources. Modal accessibility isolation
    // can hide this single subtree without touching every live filter.
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    const defs = document.createElementNS(ns, 'defs')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.style.cssText = 'position:fixed;pointer-events:none;overflow:hidden'
    svg.append(defs)
    root.append(svg)
    cleanup.push(() => svg.remove())
    const records = new Map(),
      pressureTransitions = new Map()
    let pressureFrame = 0
    const enabled = () =>
      !opaque.matches && !forced.matches && !contrast.matches
    const { acquire: acquireNormals, release: releaseNormals } = normalMapsFor(document)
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
        local = el.matches(localLens),
        curved = header || local,
        // Reuse one normal field across all widths of a list or editor.
        sliced = curved || el.matches('.eu-table-frame,.eu-sidebar,.eu-command-palette')
      if (rec.surface !== el) {
        rec.surface.style.setProperty('--dk-picker-height', liveH + 'px')
      }
      // Preserve the short-axis curve at full resolution, even on very wide toolbars.
      const cap = sliced
        ? Math.min(
            Math.floor((Math.min(liveW, liveH) - 2) / 2),
            Math.round(r * (local ? 1.25 : 1.625)),
          )
        : r
      const w = sliced ? 2 * cap + 2 : liveW,
        h = sliced ? 2 * cap + 2 : liveH
      const slider = el.matches('.eu-slider-optical-plane'),
        switchLens = el.matches('.dk-switch .dk-thumb'),
        margin = curved ? 16 : slider ? 24 : 48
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
      // Thinner controls bend the scene over a shorter distance. Sample
      // the scene itself for the reflection, on the blue normal channel.
      // Do not bring a distant patch of the background into a tiny check
      // or counter. Limit the optical throw by the short-axis curvature.
      // Use the same cap for both shapes during the counter's width morph.
      const thickness = local ? Math.min(.62, .28 + .02 * band) : 1
      const shift = peakRefraction() * band * (slider ? .79 : switchLens ? .39 : thickness)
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
        const lightResponse = `<feFuncR type="gamma" exponent="2"/><feFuncG type="gamma" exponent="2"/><feFuncB type="gamma" exponent="2"/><feFuncA type="linear" slope=".07"${curved ? ' data-rim-light=""' : ''}/>`
        const volumeReflection = slider ? `
          <feColorMatrix in="normal" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="volumeRim"/>
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.8" result="ambient"/>
          <feComponentTransfer in="ambient" result="rimReflection">
            <feFuncR type="gamma" exponent=".75"/><feFuncG type="gamma" exponent=".75"/><feFuncB type="gamma" exponent=".75"/>
            <feFuncA type="linear" data-dk-volume-rim=""/>
          </feComponentTransfer>
          <feComposite in="rimReflection" in2="volumeRim" operator="in" result="lightScatter"/>` : ''
        filter.innerHTML = `${sliced ? Array.from({ length: 9 }, (_, i) => '<feImage result="normal' + i + '" preserveAspectRatio="none"/>').join('') + '<feMerge result="normal">' + Array.from({ length: 9 }, (_, i) => '<feMergeNode in="normal' + i + '"/>').join('') + '</feMerge>' : '<feImage result="normal" preserveAspectRatio="none"/>'}
          <feComponentTransfer in="normal" result="normalField"><feFuncR type="linear" slope="1.003937" intercept="-.003937"/><feFuncG type="linear" slope="1.003937" intercept="-.003937"/></feComponentTransfer>
          <feGaussianBlur in="SourceGraphic" data-dk-blur="" result="frosted"/>
          <feDisplacementMap in="frosted" in2="normalField" xChannelSelector="R" yChannelSelector="G" result="glassBody"/>
          ${spectrum}
          ${
            curved
              ? `<feColorMatrix in="normal" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="rimMask"/>
          <feGaussianBlur in="glassBody" stdDeviation="2.5" result="nearbyLight"/>
          <feComponentTransfer in="nearbyLight" result="environmentLight">${lightResponse}</feComponentTransfer>
          <feComposite in="environmentLight" in2="rimMask" operator="in" result="lightScatter"/>`
              : volumeReflection || `<feComponentTransfer in="glassBody" result="lightScatter">${lightResponse}</feComponentTransfer>`
          }
          <feBlend in="${slider ? 'lensBody' : 'glassBody'}" in2="lightScatter" mode="screen"/>`
        defs.append(filter)
        rec.filter = filter
        rec.frost = filter.querySelector('[data-dk-blur]')
        rec.displacement = filter.querySelector('feDisplacementMap')
        rec.redWave = filter.querySelector('[data-dk-red-wave]')
        rec.volumeRim = filter.querySelector('[data-dk-volume-rim]')
        rec.contactRim = local ? filter.querySelector('[data-rim-light]') : null
        rec.nearby = local ? filter.querySelector('[result="nearbyLight"]') : null
        rec.images = [...filter.querySelectorAll('feImage')]
        rec.surface.style.setProperty('--dk-glass-optics', 'url(#' + filter.id + ')')
      }
      sizeOptics(rec, liveW, liveH)
      rec.filter.dataset.bezel = band.toFixed(2)
      rec.filter.dataset.refraction = shift.toFixed(3)
      rec.filter.dataset.profile = slider ? 'volume-capsule' : 'convex-squircle'
      rec.baseScale = shift * 2
      // Sample reflected light over the actual shoulder, keeping reflections
      // local on small radii. The foreground and cached normals are untouched.
      rec.nearby?.setAttribute('stdDeviation', Math.min(2.5, band / 8))
      rec.blur = blur
      if (!rec.contactRim) rec.frost.setAttribute('stdDeviation', blur)
      paintPressure(rec)
      if (rec.normals?.key !== geometry) {
        releaseNormals(rec)
        const normals = acquireNormals(geometry, () =>
          renderNormals(document, w, h, r, cap, margin, band, sliced, slider ? shift : 0))
        rec.normals = normals
        rec.images.forEach((image, i) => image.setAttribute('href', normals.images[i]))
      }
    }
    function paintPressure(rec) {
      const pressure = rec.pressure || 0
      const scale = rec.baseScale * (1 + 0.04 * pressure)
      rec.displacement?.setAttribute('scale', scale)
      rec.redWave?.setAttribute('scale', Math.max(0, scale - 7.1))
      rec.volumeRim?.setAttribute('slope', (.10 + .41 * pressure).toFixed(3))
      if (rec.contactRim) {
        // A compressed lens transmits a clearer scene. Only the sampled
        // background changes, never the type or the progress strokes.
        rec.contactRim.setAttribute('slope', (.075 + .19 * pressure).toFixed(3))
        rec.frost.setAttribute('stdDeviation', +(rec.blur * (1 - .25 * pressure)).toFixed(2))
      }
    }
    // Resting lenses already have their scale. Geometry changes still
    // paint unconditionally when the filter is built or resized.
    function setPressure(rec, value) {
      if ((rec.pressure || 0) === value) return
      rec.pressure = value
      paintPressure(rec)
    }
    function tickPressure() {
      // Pointer events may be newer than the frame timestamp on a busy page.
      const now = performance.now()
      pressureFrame = 0
      for (const [el, tween] of pressureTransitions) {
        const rec = records.get(el)
        if (!rec || !el.isConnected) {
          pressureTransitions.delete(el)
          continue
        }
        const t = Math.min(1, (now - tween.start) / tween.duration),
          ease = 1 - Math.pow(1 - t, 3)
        setPressure(rec, tween.from + (tween.to - tween.from) * ease)
        if (t === 1) pressureTransitions.delete(el)
      }
      if (pressureTransitions.size)
        pressureFrame = requestAnimationFrame(tickPressure)
    }
    function pressure(el, value, immediate = false) {
      const rec = records.get(el)
      if (!rec) return
      // Couple the small counter lens to its own field without making the
      // digits move or adding another interactive target.
      if (el.matches('.eu-textarea-frame')) {
        const meter = el.nextElementSibling
        if (meter?.matches('.eu-textarea-meter') && (!value || !meter.hasAttribute('aria-hidden')))
          pressure(meter, value * .65, immediate)
      }
      const live = enabled() && !reduced.matches
      const from = rec.pressure || 0
      const to = live ? Math.max(0, Math.min(1, value)) : 0
      if (!immediate && live && Math.abs(from - to) > 0.0001) {
        pressureTransitions.set(el, {
          from,
          to,
          start: performance.now(),
          duration: to ? 150 : 200,
        })
        if (!pressureFrame) pressureFrame = requestAnimationFrame(tickPressure)
      } else {
        // A tap can finish before the first frame of its press.
        pressureTransitions.delete(el)
        setPressure(rec, to)
      }
      if (!pressureTransitions.size) {
        cancelAnimationFrame(pressureFrame)
        pressureFrame = 0
      }
    }
    // Only this runtime owns each filter's bounds. Compare numeric geometry
    // before touching the SVG, including when a short axis changes the cap.
    function sizeOptics(rec, w, h) {
      const { filter, images, margin, cap } = rec
      if (!filter || w < 2 || h < 2) return
      const previous = rec.bounds
      const horizontal = previous?.w !== w, vertical = previous?.h !== h
      const edge = previous?.margin !== margin, corner = previous?.cap !== cap
      if (!horizontal && !vertical && !edge && !corner) return
      rec.bounds = { w, h, margin, cap }
      function frame(node) {
        if (edge) {
          node.setAttribute('x', -margin)
          node.setAttribute('y', -margin)
        }
        if (horizontal || edge) node.setAttribute('width', w + margin * 2)
        if (vertical || edge) node.setAttribute('height', h + margin * 2)
      }
      frame(filter)
      if (!rec.sliced) return frame(images[0])

      // A change in width moves the last column and stretches the middle
      // one. The same applies to rows. The fixed corners need no DOM reads.
      const start = edge ? -margin : null
      const middle = corner ? cap : null
      const outer = edge || corner ? margin + cap : null
      const xs = [start, middle, horizontal || corner ? w - cap : null]
      const ys = [start, middle, vertical || corner ? h - cap : null]
      const widths = [outer, horizontal || corner ? w - 2 * cap : null, outer]
      const heights = [outer, vertical || corner ? h - 2 * cap : null, outer]
      images.forEach((image, i) => {
        const col = i % 3, row = Math.floor(i / 3)
        if (xs[col] !== null) image.setAttribute('x', xs[col])
        if (ys[row] !== null) image.setAttribute('y', ys[row])
        if (widths[col] !== null) image.setAttribute('width', widths[col])
        if (heights[row] !== null) image.setAttribute('height', heights[row])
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
          (!rec.filter && el.matches('.dk-glass-surface,.dk-tooltip,.dk-dialog,.eu-collection-popup,.eu-slider-optical-plane,.dk-switch .dk-thumb'))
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
    function refresh(resize) {
      if (resize && enabled()) schedule(records.keys())
      for (const el of records.keys()) pressure(el, 0, true)
    }
    optics = { defs, pressure, update, refresh }
    function update(changes) {
      let checkDescendants = false
      for (const change of changes) {
        // A button can keep its DOM node and focus while its material changes.
        if (change.type === 'attributes') {
          const el = change.target
          if (change.attributeName !== 'data-variant' || !el.matches('.dk-button')) continue
          if (el.matches(glassSelector)) register(el)
          else unregister(el)
          continue
        }
        if (change.target === defs) continue
        for (const node of change.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(opticsSelector)) register(node)
          if (node.childElementCount) node.querySelectorAll(opticsSelector).forEach(register)
        }
        // Replacing text or a counter digit cannot detach any other lens.
        // A removed leaf can itself be a registered or pending surface.
        if (!checkDescendants) for (const node of change.removedNodes) {
          if (!(node instanceof Element)) continue
          if (node.childElementCount) { checkDescendants = true; break }
          if (records.has(node) && !owns(node)) unregister(node)
        }
      }
      if (checkDescendants) for (const el of records.keys())
        if (!owns(el)) unregister(el)
    }
    cleanup.push(() => {
      observer.disconnect()
      cancelAnimationFrame(pressureFrame)
      for (const [el, rec] of records) {
        cancelUpdate(el, rec)
        releaseNormals(rec)
        rec.surface.style.removeProperty('--dk-glass-optics')
        if (rec.surface !== el) rec.surface.style.removeProperty('--dk-picker-height')
      }
      records.clear()
      pressureTransitions.clear()
    })
  }
  const panelSelector = '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-dialog,.dk-tooltip,.eu-collection-popup:has(.eu-calendar),' + collectionPanel
  const hostSelector = '[data-eu-glass-host]'
  const groupSelector = '[data-eu-glass-host="group"]'
  const contentSurface = '[data-eu-glass-host="surface"]'
  const controlSelector =
    '.dk-segments>button,.dk-tab-list>:is(button,[role=tab]),.dk-button,.dk-field select,.dk-field :is(input,textarea),.eu-date-control,.eu-glass-switch,' + navigationControl
  const menuButton = 'button:is([aria-haspopup="true"],[aria-haspopup="menu"])'
  const interactiveSelector = 'button,a[href],input,select,textarea,label,[contenteditable]:not([contenteditable=false]),[role=option],[role=button],[role=tab],[role=switch],[role=radio],[role=slider],[role=checkbox],summary'
  const surfaceSelector = panelSelector + ',' + hostSelector
  const targetSelector = [controlSelector, interactiveSelector, surfaceSelector, collectionHit, collectionPlane, wells, '.eu-toast'].join(',')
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
  const customPicker = animate && CSS?.supports('(appearance: base-select) and selector(::picker(select))')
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
    // Anchor native selection on the editor, but keep its overlay, thumb and
    // resize corner in the same coordinate system through the entire spring.
    if (front.matches('.eu-textarea-frame > textarea')) return [front.parentElement]
    if (front.matches('.dk-field :is(input,textarea)')) {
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
    // Match the table check's visible expansion even when the standalone
    // checkbox uses just the painted square as its hit target.
    const check = el.matches('.eu-row-check') && el.querySelector('span')
    const standaloneCheck = check && check.matches(checkFace)
    const ratio = check?.offsetWidth ? (standaloneCheck ? Math.max(44, el.offsetWidth) : el.offsetWidth) / check.offsetWidth : 1
    const state = {
      el,
      host: el.hasAttribute('data-eu-glass-layer') ? el.closest('[data-eu-glass-host]:not([aria-hidden=true])') : el,
      panel,
      local,
      standaloneCheck,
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
      if (state.standaloneCheck) pointer?.refresh(el)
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
      if (active) {
        paintMotion(state)
        moving = true
      } else if (state.held) {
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
    const menuTrigger = type === 'mouse' && target.closest(menuButton)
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
        region: button && pressRegion(button, event, () => releaseMovedOpener(button)),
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
  function releaseMovedOpener(button) {
    if (signal.aborted || gesture?.menuTarget !== button) return
    endMotion(null, true)
    pointer?.releaseOpener(button)
  }
  function clearMenuDrag(event) {
    if (!event || menuDrags.get(document)?.id === event.pointerId) menuDrags.delete(document)
  }
  subscribeDragMoves(root, signal, (event, interrupted, next, popup) => {
    if (interrupted) return endMotion(event, true)
    if (next !== undefined && next !== gesture?.menuTarget) {
      if (gesture?.menuTarget) endMotion(event, true)
      if (next) {
        let x = event.clientX, y = event.clientY
        // Start the pull at the crossed edge, even if a fast move
        // skipped the padding. Read geometry only on hand-off.
        if (next === popup) {
          const rect = next.getBoundingClientRect()
          x = bound(x, rect.left, rect.right)
          y = bound(y, rect.top, rect.bottom)
        }
        beginMotion(next, event.pointerId, event.pointerType, x, y)
      }
    }
    moveMotion(event, event.pointerId)
  })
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
    if (drag?.button && owns(drag.button)) {
      drag.region.invalidate()
      if (gesture?.menuTarget === drag.button && !drag.region.contains()) releaseMovedOpener(drag.button)
    }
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
  on(window, 'resize', () => {
    const drag = menuDrags.get(document)
    if (drag?.button && owns(drag.button)) drag.region.invalidate()
    clearMotion()
  })
  on(document, 'visibilitychange', () => {
    if (document.hidden) clearMotion()
  })
  let switchWash
  // Optics and switch masks see the same row reorders. Share the child
  // mutation records and classify each move only once within this root.
  const attributeFilter = optics ? ['data-held', 'data-variant'] : ['data-held']
  watch(root, { childList: true, subtree: true, attributeFilter }, (records) => {
    // Installing or retiring our own filters changes neither hit targets
    // nor the switch mask. The SVG is fixed-size and outside normal flow.
    if (optics && records.every(record => record.target === optics.defs)) return
    const changes = surfaceChanges(records)
    if (!changes.length) return switchWash?.invalidate()
    optics?.update(changes)
    if (changes.every(change => change.attributeName === 'data-variant')) return
    // Scrolling can release a stationary command without a pointermove.
    // Retire its spring, keeping the drag live for a deliberate re-entry.
    const command = gesture?.menuTarget
    if (command && changes.some(c => c.attributeName === 'data-held' && c.target === command) &&
        command.matches('.eu-command:not([data-held])')) endMotion(null, true)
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
  let textures = lightTextures.get(document)
  if (!textures) lightTextures.set(document, textures = new Map())
  cleanup.push(() => {
    textures.delete(base)
    textures.delete(sheen)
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
      const profileKey = cssSize + ':' + key
      textures.set(canvas, profileKey)
      for (const [source, painted] of textures) {
        if (source !== canvas && painted === profileKey && source.isConnected) {
          ctx.drawImage(source, 0, 0)
          return
        }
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
  function measureGlass(target) {
    if (!target?.isConnected) return null
    // The shared light lives in the top layer. Clip even a partly scrolled
    // notification or close button to the same boundary as its actual row.
    const bounds = target.getBoundingClientRect()
    const region = target.closest('.eu-toast-region')
    let clipPath = ''
    if (region) {
      // The scrollport has extra shadow space and moves with the spring.
      // Only the fixed host limits light reflected by the card.
      const layer = region.parentElement.getBoundingClientRect()
      const top = Math.max(0, layer.top - bounds.top)
      const bottom = Math.max(0, bounds.bottom - layer.bottom)
      if (top || bottom) clipPath = 'inset(' + top + 'px 0 ' + bottom + 'px)'
    }
    return { target, bounds, clipPath, radius: getComputedStyle(target).borderRadius }
  }
  function fitGlass({ bounds: r, radius, clipPath }) {
    Object.assign(glass.style, {
      clipPath,
      translate: r.left + 'px ' + r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
      borderRadius: radius,
    })
  }
  function placeGlass(measured, x, y, pressed) {
    if (!measured) {
      glass.removeAttribute('data-on')
      return
    }
    const { target, bounds: r } = measured
    fitGlass(measured)
    sheen.style.translate = (x - r.left) + 'px ' + (y - r.top) + 'px'
    // The shared selection pane owns the highlight from press through
    // selection. Keep the lens physics and ambient light independent.
    const choice = target.matches('.dk-segments > button,.dk-tab-list > :is(button,[role=tab]),[role=group] > .dk-button[aria-pressed]')
      || (target.matches(pageControl) && target.querySelector('.eu-page-number') !== null)
    const covered = choice && (pressed || target.matches('[aria-selected=true],[aria-checked=true],[aria-pressed=true],[aria-current=page]'))
    // The light is in the top layer, outside the toast's swipe mask.
    // Let the local refraction carry the gesture once the card departs.
    const toast = target.matches('.eu-toast-surface')
    glass.toggleAttribute('data-eu-toast', toast)
    glass.toggleAttribute('data-covered', covered || (toast && target.parentElement.matches('[data-eu-swipe],[data-eu-returning]')))
    glass.toggleAttribute('data-on', true)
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
    // Rail and grip contacts can change refraction without taking the
    // gesture away from the browser or translating the scrollport.
    const handle = target?.closest?.('.eu-textarea-grip,.eu-textarea-rail,.eu-scrollbar')
    if (handle) {
      const well = handle.parentElement
      return owns(well) && well.matches(wells) &&
        !well.closest('[inert],[hidden],[data-eu-glass-static],[aria-disabled=true]') ? well : null
    }
    const front = interactionTarget(target)
    if (!front || target.closest('option, optgroup, .eu-glass-switch')) return null
    // Menu drag selection already hands pressure between commands. Clip
    // the moving light to the panel, not the item where the drag began.
    if (front.matches('.eu-toast')) return front.querySelector(':scope > .eu-toast-surface')
    if (front.matches('.eu-textarea-frame > textarea')) return front.parentElement
    if (front.matches('.eu-glass-checkbox .eu-row-check')) return front.querySelector('span')
    if (front.matches(collectionHit)) return front.closest(collectionPlane)
    if (front.matches('.dk-slider-input')) return front.parentElement.querySelector('.dk-slider-thumb')
    if (front.matches(glassSelector + ',.dk-button,.dk-segments>button,.dk-tab-list>:is(button,[role=tab]),.dk-field :is(input,textarea),' + navigationControl)) return front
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
    // The local lens carries a touch swipe once the fixed highlight is
    // fully transparent. Track it throughout the fade and on any reversal.
    if (!mouse && contact && contact.surface === material && material.isConnected &&
      glass.hasAttribute('data-eu-toast') && glass.hasAttribute('data-covered') &&
      material.parentElement?.hasAttribute('data-eu-swipe') &&
      getComputedStyle(glass).opacity === '0') return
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
    // Read the target before moving the wash. Otherwise every light frame
    // has to flush those writes to compute the same target's geometry.
    const next = contact?.surface || lightSurface(activeTarget)
    const measured = measureGlass(next)
    if (mouse && fine.matches && point) {
      switchWash?.paint(point, modal)
      wash.style.transform =
        'translate3d(' + point.x + 'px,' + point.y + 'px,0)'
      host.toggleAttribute('data-on', true)
    } else host.removeAttribute('data-on')
    if (next !== material && wave && next !== pulseTarget) {
      wave.cancel()
      wave = null
      pulseTarget = null
    }
    material = next
    const bounds = placeGlass(measured, pos.x, pos.y, !!contact)
    if (contact && bounds) locateSpread(bounds, pos.x, pos.y)
  }
  function scheduleLight() {
    if (!frame && lightAllowed()) frame = requestAnimationFrame(drawLight)
  }
  function queue() {
    if (contact || (point && mouse && fine.matches)) scheduleLight()
  }
  function clear() {
    // Editing can produce many keydowns after the first one hid the light.
    if (!point && !activeTarget && !contact && !pulseTarget && !frame) return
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
    const bounds = placeGlass(measureGlass(surface), x, y, true)
    if (!bounds) return null
    locateSpread(bounds, x, y)
    pulseTarget = surface
    return { surface, x, y }
  }
  function press(target, x, y, id = 'keyboard') {
    const next = prepare(target, x, y)
    if (!next) return
    if (contact && contact.surface !== next.surface)
      optics?.pressure(opticalPlane(contact.surface), 0)
    optics?.pressure(opticalPlane(next.surface), 1)
    // A resting spread is invisible. Only a reversal needs its current
    // transform and opacity, which would otherwise force layout on press.
    const state = wave ? getComputedStyle(spread) : null,
      opacity = state ? Number(state.opacity) : 0,
      transform = state?.transform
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
    function finish(event) {
      if (event && event.target !== wave) return
      wave = null
      pulseTarget = null
      if (!point || !mouse) {
        glass.removeAttribute('data-on')
        material = null
      }
    }
    if (wave) wave.onfinish = wave.oncancel = finish
    else finish()
    if (!surface?.isConnected) clear()
    else queue()
  }
  // The cursor is native. Only the material light follows page input.
  cleanup.push(subscribePointerMoves(root, (event, local) => {
    // A portal hand-off may still belong to a different theme. Idle roots
    // have no exit or ongoing press and need no synchronous media query.
    if (!local && !point && !contact && !gesture?.menuTarget) return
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
    if (!local && !contact) {
      if (point) clear()
      return
    }
    mouse = true
    point = { x: event.clientX, y: event.clientY }
    scheduleLight()
  }))
  on(
    root,
    'pointerdown',
    (event) => {
      if (!event.isPrimary || !owns(event.target)) return
      if (event.button === 0 && contact?.id === 'keyboard') releaseKey(true)
      if (contact && contact.id !== event.pointerId) return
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
  // The key that started a press owns both the spring and the light.
  // Focus can move away while Space is still held, before its keyup.
  let activationKey
  function releaseKey(cancelled) {
    activationKey = null
    if (gesture?.id === 'keyboard') endMotion(null, cancelled)
    if (contact?.id === 'keyboard') release()
  }
  on(window, 'keyup', event => {
    if (event.key === activationKey) releaseKey(false)
  }, { capture: true, passive: true })
  on(root, 'blur', event => {
    if (event.target !== gesture?.keyTarget) return
    // Opening a menu deliberately transfers focus into its portal.
    if (!event.target.matches(menuButton + '[aria-expanded="true"]')) releaseKey(true)
  }, true)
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
      if (event.repeat || (gesture && gesture.id !== 'keyboard')) return
      const activating = event.key === 'Enter' || event.key === ' '
      if (!activating && (gesture || contact)) return
      clear()
      if (!activating ||
        (isEditing(event.target) && !event.target.matches('input[role=switch],.eu-row-check input'))) return
      const target = event.target.closest(controlSelector + ',' + cell)
      if (!owns(target)) return
      beginMotion(event.target, 'keyboard', 'keyboard', 0, 0)
      if (gesture?.id === 'keyboard') {
        activationKey = event.key
        gesture.keyTarget = event.target
        press(target)
      }
    },
    true,
  )
  function followToast({ target }) {
    if (!owns(target)) return
    // The release pulse has no pointer on touch screens. Keep its local
    // origin while the card coasts and rebounds under the fixed header.
    if (!contact && !(point && mouse && fine.matches) && wave && pulseTarget && target.contains(pulseTarget)) {
      const measured = measureGlass(pulseTarget)
      if (measured) fitGlass(measured)
    } else queue()
  }
  on(root, 'eu-toast-pull', followToast, true)
  on(document, 'scroll', event => {
    switchWash?.invalidate()
    if (event.target.matches?.('.eu-toast-region')) followToast(event)
    else queue()
  }, { capture: true, passive: true })
  function refreshWashAfterLayout(event) {
    // Reacquire the hover under a stationary pointer after a caught or
    // completed return. Do not poll layout while the card is in flight.
    if (event.propertyName === '--eu-toast-offset') queue()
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
    on(preference.changes, 'change', () => {
      if (preference !== fine) optics?.refresh(preference !== reduced)
      if (preference === reduced) clearMotion()
      clear()
    })
  pointer = {
    releaseOpener: button => { if (contact?.surface === button) release() },
    prune: () => {
      if (modal && !modal.isConnected) modal = null
      if ([activeTarget, pulseTarget, material, contact?.surface].some(node => node && !node.isConnected)) clear()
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
