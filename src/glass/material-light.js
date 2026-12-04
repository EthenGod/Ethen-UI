import { mountSceneLight, refreshSceneLight } from '../lib/scene-light.js'

const surfaces = '.dk-glass-surface,.dk-dialog,.dk-tooltip,.dk-segments,.dk-tab-list,.dk-segments>button,.dk-tab-list>button,.dk-button,.dk-field input,.dk-field select,.dk-slider-input,.eu-glass-switch,[data-eu-glass-host]'
function material(target) {
  if (!target?.closest('[data-dk-theme]')?.hasAttribute('data-eu-light-root')) return null
  if (target.closest('option,optgroup')) return target.closest('select')?.querySelector('.dk-picker-size') || null
  const el = target.closest(surfaces)
  if (!el) return null
  if (el.matches('.dk-slider-input')) return el.parentElement.querySelector('.dk-slider-thumb')
  if (el.matches('.eu-glass-switch')) return el.querySelector('.dk-switch')
  if (el.hasAttribute('data-eu-glass-host')) return el.querySelector(':scope > [data-eu-glass-layer],:scope > .eu-suite-header-material > [data-eu-glass-layer]') || el
  return el
}

// The source is radially symmetric in the incident plane. Cache its physical
// distance falloff and the flat-face response; only the curved rim needs a
// directional normal per sample. Held and ambient surfaces share these tables.
const illumination = new Map()
function lamp(power) {
  const level = Math.round(power * 16)
  if (illumination.has(level)) return illumination.get(level)
  const gain = level / 16, reach = 79 + 50 * gain, height = 24 + 15 * gain
  const flat = new Uint8Array(257), inverseLength = new Float32Array(257)
  const irradiance = new Float32Array(257), halfVector = new Float32Array(257)
  for (let i = 0; i <= 256; i++) {
    const d2 = reach * reach * i / 256
    inverseLength[i] = 1 / Math.sqrt(d2 + height * height)
    const lz = height * inverseLength[i]
    halfVector[i] = 1 / Math.sqrt(2 + 2 * lz)
    irradiance[i] = 255 * (1 - i / 256) ** 2 * (1 + gain * .78)
    flat[i] = Math.round(irradiance[i] * ((.024 + .105 * gain) * lz + .045 * ((1 + lz) * .5) ** 7))
  }
  const values = { reach, height, flat, inverseLength, irradiance, halfVector }
  illumination.set(level, values)
  return values
}

// The broad transmitted light is already in the real backdrop, bent by the
// original SVG lens. This local pass adds the bevel reflection and inner caustic.
function expose(patch, shape, x, y, power, tint, environment, underInk) {
  const { rect, radius, originX, originY, scaleX, scaleY } = shape
  const faceGain = underInk ? Math.min(.22, shape.faceGain) : shape.faceGain
  const { reach, height, flat, inverseLength, irradiance, halfVector } = lamp(power)
  const left = Math.max(Math.floor(rect.left), Math.floor(x - reach))
  const top = Math.max(Math.floor(rect.top), Math.floor(y - reach))
  const w = Math.ceil(Math.min(rect.right, x + reach)) - left
  const h = Math.ceil(Math.min(rect.bottom, y + reach)) - top
  const { canvas, ctx } = patch
  if (w < 1 || h < 1) { canvas.hidden = true; return }
  const density = Math.min(1, Math.sqrt(3300 / (w * h)))
  const cw = Math.max(1, Math.round(w * density)), ch = Math.max(1, Math.round(h * density))
  if (canvas.width !== cw || canvas.height !== ch || !patch.image) {
    canvas.width = cw
    canvas.height = ch
    patch.image = ctx.createImageData(cw, ch)
    patch.tint = null
  }
  const pixels = patch.image.data
  if (patch.tint !== tint) {
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = tint[0]; pixels[i + 1] = tint[1]; pixels[i + 2] = tint[2]
    }
    patch.tint = tint
  }
  const halfW = rect.width / 2, halfH = rect.height / 2
  const r = Math.min(halfW, halfH, radius), bevel = Math.min(11, Math.max(3, r * .64))
  const centerX = rect.left + halfW, centerY = rect.top + halfH
  const stepX = w / cw, stepY = h / ch, distanceScale = 256 / (reach * reach)
  for (let row = 0, i = 3; row < ch; row++) {
    const sy = top + (row + .5) * stepY, dy = y - sy, py = sy - centerY
    const qy = Math.abs(py) - halfH + r, ay = Math.max(qy, 0)
    for (let col = 0; col < cw; col++, i += 4) {
      const sx = left + (col + .5) * stepX, dx = x - sx, px = sx - centerX
      const dist = Math.min(256, Math.round((dx * dx + dy * dy) * distanceScale))
      const qx = Math.abs(px) - halfW + r, ax = Math.max(qx, 0)
      const corner = ax && ay ? Math.sqrt(ax * ax + ay * ay) : ax + ay
      const depth = r - corner - Math.min(Math.max(qx, qy), 0)
      if (depth < 0 || dist === 256) { pixels[i] = 0; continue }
      if (depth >= bevel * 1.55) { pixels[i] = faceGain * flat[dist]; continue }
      const nx = Math.sign(px) * (corner ? ax / corner : +(qx > qy))
      const ny = Math.sign(py) * (corner ? ay / corner : +(qy >= qx))
      const facing = (nx * dx + ny * dy) * inverseLength[dist]
      const lz = height * inverseLength[dist]
      const slope = .96 * Math.max(0, 1 - depth / bevel) ** 2
      const nz = Math.sqrt(1 - slope * slope)
      const halfDot = Math.max(0, (facing * slope + (lz + 1) * nz) * halfVector[dist])
      const fresnel = .045 + .88 * (1 - nz) ** 3
      const specular = (fresnel + .25 * slope) * halfDot ** 14
      // Approximate the inward caustic of a curved glass edge (reference index 1.5).
      const causticDepth = bevel * (.32 + .66 * Math.abs(facing) / 1.5)
      const band = Math.max(0, 1 - Math.abs(depth - causticDepth) / (bevel * .57))
      const caustic = Math.max(0, -facing) * band * band * .3
      const rim = Math.max(0, facing) * slope * (.32 + .45 * fresnel)
      const face = faceGain * (.024 + .105 * power) * lz
      pixels[i] = Math.min(168, irradiance[dist] * (rim + specular * (faceGain + (1 - faceGain) * slope) + caustic + face))
    }
  }
  ctx.putImageData(patch.image, 0, 0)
  // In a high-key scene most of the unpressed face already reflects sky
  // light. A compressed lens catches a broader highlight toward the optical
  // axis and returns the scene's own hue on the trailing side of that bend.
  if (power && environment.brightness) {
    const axis = Math.atan2(centerY - y, centerX - x), gain = power * environment.brightness * faceGain
    ctx.save()
    ctx.scale(cw / w, ch / h)
    ctx.beginPath()
    ctx.roundRect(rect.left - left, rect.top - top, rect.width, rect.height, r)
    ctx.clip()
    ctx.translate(x - left, y - top)
    ctx.rotate(axis)
    ctx.scale(1, .78)
    const reflected = ctx.createRadialGradient(-12, 0, 0, -12, 0, reach * .8)
    reflected.addColorStop(0, 'rgba(255,253,246,' + .52 * gain + ')')
    reflected.addColorStop(.44, 'rgba(255,253,246,' + .33 * gain + ')')
    reflected.addColorStop(1, 'rgba(255,253,246,0)')
    ctx.fillStyle = reflected
    ctx.fillRect(-reach, -reach * 1.4, reach * 2, reach * 2.8)
    const returned = ctx.createRadialGradient(42, 0, 0, 42, 0, reach * .55)
    returned.addColorStop(0, 'rgba(' + environment.returned + ',' + .33 * gain + ')')
    returned.addColorStop(1, 'rgba(' + environment.returned + ',0)')
    ctx.fillStyle = returned
    ctx.fillRect(-reach, -reach * 1.4, reach * 2, reach * 2.8)
    ctx.restore()
  }
  Object.assign(canvas.style, {
    transform: 'translate3d(' + (left - originX) / scaleX + 'px,' + (top - originY) / scaleY + 'px,0)',
    width: w / scaleX + 'px', height: h / scaleY + 'px',
  })
}
export function mountMaterialLight(root, optics) {
  const doc = root.ownerDocument, win = doc.defaultView
  const host = doc.createElement('div')
  host.className = 'dk-light-overlay'
  host.setAttribute('aria-hidden', 'true')
  root.append(host)
  const transparent = win.matchMedia('(prefers-reduced-transparency:no-preference)')
  const acceptsLight = () => transparent.matches && win.CSS?.supports('backdrop-filter', 'blur(1px)')
  const patches = [], geometry = new WeakMap()
  let active = [], nearby = [], previousCell = '', palette = '', tint, environment, pressed = null, lastTarget = null

  function attach(index, surface) {
    if (!patches[index]) {
      const canvas = doc.createElement('canvas')
      canvas.className = 'dk-material-light'
      canvas.setAttribute('aria-hidden', 'true')
      patches[index] = { canvas, ctx: canvas.getContext('2d') }
    }
    const patch = patches[index]
    // Replaced fields cannot paint children. Their adjoining light stays in
    // the field's own stacking context, underneath menus, tooltips and sheets.
    const holder = surface.matches('input, select, .dk-picker-size') ? surface.parentElement : surface
    if (patch.canvas.parentElement !== holder) holder.append(patch.canvas)
    patch.canvas.hidden = false
    return patch
  }
  function measure(el, patch) {
    const rect = el.getBoundingClientRect()
    const rule = win.getComputedStyle(el).borderTopLeftRadius
    // The flat face behind native ink has a conservative exposure budget;
    // rim normals, focused caustics and large empty panel faces retain theirs.
    const faceGain = el.matches('button,input,select,.dk-tooltip,.dk-picker-size,[data-eu-glass-host=field]') ? .28 : 1
    const radius = rule.endsWith('%') ? Math.min(rect.width, rect.height) * parseFloat(rule) / 100 : parseFloat(rule) || 0
    // The native top-layer picker is an anonymous containing block. Its
    // measured inset:0 sibling supplies the real origin and opening scale.
    if (el.matches('.dk-picker-size')) return { rect, radius, faceGain,
      originX: rect.left, originY: rect.top,
      scaleX: rect.width / (el.offsetWidth || rect.width || 1),
      scaleY: rect.height / (el.offsetHeight || rect.height || 1) }
    const parent = patch.canvas.offsetParent
    if (!parent || parent === doc.body)
      return { rect, radius, faceGain, originX: -win.scrollX, originY: -win.scrollY, scaleX: 1, scaleY: 1 }
    const box = parent === el ? rect : parent.getBoundingClientRect()
    const scaleX = parent.offsetWidth ? box.width / parent.offsetWidth : 1
    const scaleY = parent.offsetHeight ? box.height / parent.offsetHeight : 1
    return { rect, radius, faceGain, scaleX, scaleY,
      originX: box.left + (parent.clientLeft - parent.scrollLeft) * scaleX,
      originY: box.top + (parent.clientTop - parent.scrollTop) * scaleY }
  }
  function setHeldLight(surface, held, immediate = false) {
    surface.toggleAttribute('data-eu-held-light', held)
    optics?.pressure(surface, held ? 1 : 0, immediate)
  }
  function clear() {
    if (pressed) setHeldLight(pressed, false, true)
    pressed = lastTarget = null
    active = []
    nearby = []
    previousCell = ''
    for (const patch of patches) patch.canvas.remove()
    host.removeAttribute('data-on')
    host.removeAttribute('data-held')
  }
  function paint(point) {
    if (!acceptsLight()) { if (active.length) clear(); return }
    const { x, y, power, geometryChanged } = point
    const hit = point.contact || point.target
    const direct = material(hit)
    // A label or heading often shares a large glass panel with blank space.
    // Protect the text at the incident point without dimming the whole panel.
    const underInk = !!hit.closest('label,legend,h1,h2,h3,h4,h5,h6,p,small,code,kbd,figcaption,[role=status]') ||
      (hit.childElementCount === 0 && hit.firstChild?.nodeType === 3)
    const modal = hit.closest('.dk-dialog,[role=dialog],dialog[open]')
    const key = root.closest('[data-scene]')?.dataset.scene + ':' + root.dataset.dkMode
    if (!tint || key !== palette) {
      palette = key
      const pixel = doc.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const style = win.getComputedStyle(host)
      pixel.fillStyle = style.color
      pixel.fillRect(0, 0, 1, 1)
      tint = pixel.getImageData(0, 0, 1, 1).data
      pixel.fillStyle = style.backgroundColor
      pixel.fillRect(0, 0, 1, 1)
      const rgb = Array.from(pixel.getImageData(0, 0, 1, 1).data.slice(0, 3))
      const luminance = .213 * rgb[0] + .715 * rgb[1] + .072 * rgb[2]
      environment = { brightness: Math.max(0, Math.min(1, (luminance - 128) / 72)), returned: rgb.map(v => Math.round(v * .79)).join(',') }
    }
    const cell = Math.floor(x / 24) + ',' + Math.floor(y / 24)
    if (geometryChanged || cell !== previousCell || point.target !== lastTarget) {
      previousCell = cell
      nearby = []
      const panelSelector = '[data-eu-glass-host=surface],[data-eu-glass-host=group],[data-eu-glass-host=""]'
      const panel = point.target.closest(panelSelector)
      const frame = panel && material(panel)
      if (direct && frame && frame !== direct) nearby.push(frame)
      const frameShape = frame && geometry.get(frame)
      const box = !geometryChanged && frameShape?.rect
      function probe(dx, dy) {
        if (box && x + dx >= box.left && x + dx <= box.right && y + dy >= box.top && y + dy <= box.bottom) return
        const hit = doc.elementFromPoint(x + dx, y + dy)
        if (!hit || hit.closest('.dk-dialog,[role=dialog],dialog[open]') !== modal) return
        const owner = hit.closest(panelSelector)
        const other = owner && owner !== panel ? material(owner) : material(hit)
        if (other && other !== direct && !nearby.includes(other)) nearby.push(other)
      }
      // Captured touch and press already have a receiver. For a stationary
      // pointer in free space probe adjacent physical edges before diagonals.
      if (!point.contact) {
        for (const [dx, dy] of [[-42, 0], [42, 0], [0, -40], [0, 40]]) {
          if (nearby.length >= 2) break
          probe(dx, dy)
        }
        if (!direct && !nearby.length) {
          for (const [dx, dy] of [[-30,-30],[30,-30],[-30,30],[30,30]]) {
            probe(dx, dy)
            if (nearby.length === 3) break
          }
        }
      }
    }
    const selected = (direct ? [direct, ...nearby] : nearby).slice(0, 3)
    // Attach before reading any geometry; then shade only live nearby patches.
    // The browser clips and composites each light with its own physical surface.
    const mounts = selected.map((el, i) => attach(i, el))
    const measured = selected.map((el, i) => {
      let shape = geometry.get(el)
      if (!shape || geometryChanged || active[i] !== el) {
        shape = measure(el, mounts[i])
        geometry.set(el, shape)
      }
      return shape
    })
    for (let i = 0; i < measured.length; i++)
      expose(mounts[i], measured[i], x, y, selected[i] === direct ? power : 0, tint, environment, underInk)
    for (let i = selected.length; i < patches.length; i++) patches[i].canvas.remove()
    const contact = point.held ? direct : null
    if (contact !== pressed) {
      if (pressed) setHeldLight(pressed, false)
      if (contact) setHeldLight(contact, true)
      pressed = contact
    }
    host.toggleAttribute('data-held', !!pressed)
    host.toggleAttribute('data-on', selected.length > 0)
    active = selected
    lastTarget = point.target
  }
  const dispose = mountSceneLight(root, {
    paint, clear,
    canHold: target => acceptsLight() && !target.closest('[inert],:disabled,[aria-disabled=true],[data-disabled]') && !!material(target),
  })
  return {
    refresh: el => { if (active.some(surface => el.contains(surface) || surface.contains(el))) refreshSceneLight(root) },
    prune: () => { if (active.some(el => !el.isConnected) || lastTarget && !lastTarget.isConnected) { clear(); refreshSceneLight(root) } },
    dispose: () => { dispose(); clear(); host.remove() },
  }
}
