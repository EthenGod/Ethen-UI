/*! Desktop-UI-Kit glass-runtime.js, GPL-3.0-only. Copyright EthenGod and contributors.
 * From commit 6e2c8a657069e7e8a73dc69a2fae6f25241def5b. Press targets and edge reflection adapted; see SOURCES.md. */
// Mount independent surface maps and input feedback for one theme container.
let nextFilterId = 0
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
  const glassSelector =
    '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-button:not([data-variant=ghost]),.dk-dialog,.dk-tooltip,.dk-slider-thumb,.dk-field select'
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
    // Normal pixels depend only on geometry. Keep independent SVG filters for
    // per-surface bounds, blur and pressure, and discard the last unused map.
    const normalMaps = new Map()
    function releaseNormals(rec) {
      if (!rec.normals) return
      if (--rec.normals.users === 0) normalMaps.delete(rec.normals.key)
      rec.normals = null
    }
    function renderNormals(w, h, r, cap, margin, band, sliced) {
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
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const px = ((x + 0.5) * mw) / cw - margin - w / 2,
            py = ((y + 0.5) * mh) / ch - margin - h / 2
          const qx = Math.abs(px) - (w / 2 - r),
            qy = Math.abs(py) - (h / 2 - r)
          const ax = Math.max(0, qx),
            ay = Math.max(0, qy),
            length = Math.hypot(ax, ay)
          const distance = length + Math.min(Math.max(qx, qy), 0) - r
          const u = Math.max(0, Math.min(1, -distance / band))
          const position = u * 512,
            index = Math.min(511, Math.floor(position))
          const strength =
            rays[index] + (rays[index + 1] - rays[index]) * (position - index)
          const nx = (length ? ax / length : qx > qy ? 1 : 0) * Math.sign(px)
          const ny = (length ? ay / length : qy >= qx ? 1 : 0) * Math.sign(py),
            i = (y * cw + x) * 4
          // Sample inward through the convex bevel. The flat center has no displacement.
          pixels.data[i] = Math.round(128 - 127 * nx * strength)
          pixels.data[i + 1] = Math.round(128 - 127 * ny * strength)
          // The spare blue channel carries a continuous edge-light mask, not a fixed light.
          const edge =
            edgeResponse[index] +
            (edgeResponse[index + 1] - edgeResponse[index]) * (position - index)
          pixels.data[i + 2] = sliced ? Math.round(255 * edge) : 128
          pixels.data[i + 3] = 255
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
    function updateOptics(el) {
      const rec = records.get(el)
      if (
        !rec ||
        !enabled() ||
        !el.isConnected ||
        el.offsetWidth < 2 ||
        el.offsetHeight < 2
      )
        return
      const style = getComputedStyle(el)
      const liveW = el.offsetWidth,
        liveH = el.offsetHeight,
        header = el.matches('.dk-glass-surface'),
        sliced = header
      if (rec.surface !== el) {
        rec.surface.style.setProperty('--dk-picker-height', liveH + 'px')
      }
      const r = Math.round(
        Math.min(
          parseFloat(style.borderTopLeftRadius) || 0,
          liveW / 2,
          liveH / 2,
        ),
      )
      // Preserve the short-axis curve at full resolution, even on very wide toolbars.
      const cap = header
        ? Math.min(
            Math.floor((Math.min(liveW, liveH) - 2) / 2),
            Math.round(r * 1.625),
          )
        : r
      const w = sliced ? 2 * cap + 2 : liveW,
        h = sliced ? 2 * cap + 2 : liveH
      const blur =
        parseFloat(style.getPropertyValue('--dk-glass-blur')) ||
        6
      const geometry = [sliced ? 'sliced' : 'full', w, h, r].join(':')
      const key = geometry + ':' + blur
      if (rec.key === key) {
        sizeOptics(rec, liveW, liveH)
        return
      }
      rec.key = key
      rec.sliced = sliced
      rec.cap = cap
      rec.margin = header ? 16 : 48
      const band = header
        ? cap
        : Math.min(36, Math.min(w, h) * 0.48, Math.max(12, r || 24))
      const shift = rayPeak * band,
        margin = rec.margin
      if (!rec.filter) {
        const filter = document.createElementNS(ns, 'filter')
        filter.id = 'dk-rim-' + ++nextFilterId
        filter.setAttribute('filterUnits', 'userSpaceOnUse')
        filter.setAttribute('primitiveUnits', 'userSpaceOnUse')
        filter.setAttribute('color-interpolation-filters', 'sRGB')
        // Use the original controls' light response on large lenses too. Their
        // nine-slice normal still bends the backdrop and masks light to the rim.
        const lightResponse = `<feFuncR type="gamma" exponent="2"/><feFuncG type="gamma" exponent="2"/><feFuncB type="gamma" exponent="2"/><feFuncA type="linear" slope=".07"${header ? ' data-rim-light=""' : ''}/>`
        filter.innerHTML = `${sliced ? Array.from({ length: 9 }, (_, i) => '<feImage result="normal' + i + '" preserveAspectRatio="none"/>').join('') + '<feMerge result="normal">' + Array.from({ length: 9 }, (_, i) => '<feMergeNode in="normal' + i + '"/>').join('') + '</feMerge>' : '<feImage result="normal" preserveAspectRatio="none"/>'}
          <feComponentTransfer in="normal" result="normalField"><feFuncR type="linear" slope="1.003937" intercept="-.003937"/><feFuncG type="linear" slope="1.003937" intercept="-.003937"/></feComponentTransfer>
          <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" data-dk-blur="" result="frosted"/>
          <feDisplacementMap in="frosted" in2="normalField" scale="${shift * 2}" xChannelSelector="R" yChannelSelector="G" result="glassBody"/>
          ${
            header
              ? `<feColorMatrix in="normal" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0" result="rimMask"/>
          <feGaussianBlur in="glassBody" stdDeviation="2.5" result="nearbyLight"/>
          <feComponentTransfer in="nearbyLight" result="environmentLight">${lightResponse}</feComponentTransfer>
          <feComposite in="environmentLight" in2="rimMask" operator="in" result="lightScatter"/>`
              : `<feComponentTransfer in="glassBody" result="lightScatter">${lightResponse}</feComponentTransfer>`
          }
          <feBlend in="glassBody" in2="lightScatter" mode="screen"/>`
        defs.append(filter)
        rec.filter = filter
        rec.images = [...filter.querySelectorAll('feImage')]
        rec.surface.style.setProperty('--dk-glass-optics', 'url(#' + filter.id + ')')
      }
      sizeOptics(rec, liveW, liveH)
      rec.filter.dataset.bezel = band.toFixed(2)
      rec.filter.dataset.refraction = shift.toFixed(3)
      rec.filter.dataset.profile = 'convex-squircle'
      rec.baseScale = shift * 2
      rec.displacement = rec.filter.querySelector('feDisplacementMap')
      paintPressure(rec)
      rec.filter
        .querySelector('[data-dk-blur]')
        .setAttribute('stdDeviation', blur)
      if (rec.normals?.key !== geometry) {
        releaseNormals(rec)
        let normals = normalMaps.get(geometry)
        if (!normals) {
          normals = { key: geometry, users: 0, images: renderNormals(w, h, r, cap, margin, band, sliced) }
          normalMaps.set(geometry, normals)
        }
        rec.normals = normals
        normals.users++
        rec.images.forEach((image, i) => image.setAttribute('href', normals.images[i]))
      }
    }
    function paintPressure(rec) {
      rec.displacement?.setAttribute(
        'scale',
        rec.baseScale * (1 + 0.04 * (rec.pressure || 0)),
      )
    }
    function tickPressure(now) {
      pressureFrame = 0
      for (const [el, tween] of pressureTransitions) {
        const rec = records.get(el)
        if (!rec || !el.isConnected) {
          pressureTransitions.delete(el)
          continue
        }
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
    function schedule(el) {
      const rec = records.get(el)
      if (!rec) return
      clearTimeout(rec.timer)
      if (rec.surface !== el) {
        updateOptics(el)
        return
      }
      if (rec.sliced && rec.filter) {
        sizeOptics(rec, el.offsetWidth, el.offsetHeight)
        return
      }
      // Small transient surfaces should not spend their first visible frame in an old blur.
      if (
        !rec.filter &&
        el.matches('.dk-glass-surface,.dk-tooltip,.dk-dialog')
      ) {
        updateOptics(el)
        return
      }
      // Match the live panel bounds immediately; defer only the cached normal texture.
      sizeOptics(rec, el.offsetWidth, el.offsetHeight)
      rec.timer = setTimeout(() => {
        rec.timer = 0
        updateOptics(el)
      }, 120)
    }
    const observer = new ResizeObserver((entries) =>
      entries.forEach(({ target }) => schedule(target)),
    )
    function register(el) {
      if (!owns(el) || records.has(el)) return
      // The native popup is not observable. Its absolute sizing element tracks the
      // scrollport, while its sticky sibling paints the lens behind the options.
      const surface = el.matches('.dk-picker-size') ? el.previousElementSibling : el
      if (!surface) return
      records.set(el, { key: '', filter: null, timer: 0, surface })
      observer.observe(el)
    }
    const opticsSelector = glassSelector + ',.dk-picker-size'
    root.querySelectorAll(opticsSelector).forEach(register)
    optics = { pressure }
    watch(root, { childList: true, subtree: true }, (changes) => {
      for (const change of changes)
        for (const node of change.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(opticsSelector)) register(node)
          node.querySelectorAll(opticsSelector).forEach(register)
        }
      // Adding a filter or a new control cannot detach an existing surface.
      if (!changes.some(change => change.removedNodes.length)) return
      for (const [el, rec] of records)
        if (!owns(el) || !root.contains(el)) {
          rec.surface.style.removeProperty('--dk-glass-optics')
          if (rec.surface !== el) rec.surface.style.removeProperty('--dk-picker-height')
          clearTimeout(rec.timer)
          observer.unobserve(el)
          rec.filter?.remove()
          releaseNormals(rec)
          records.delete(el)
          pressureTransitions.delete(el)
        }
    })
    cleanup.push(() => {
      observer.disconnect()
      cancelAnimationFrame(pressureFrame)
      for (const [el, rec] of records) {
        clearTimeout(rec.timer)
        rec.surface.style.removeProperty('--dk-glass-optics')
        if (rec.surface !== el) rec.surface.style.removeProperty('--dk-picker-height')
      }
      records.clear()
      normalMaps.clear()
      pressureTransitions.clear()
    })
    for (const preference of [opaque, forced, contrast])
      on(preference, 'change', () => {
        if (enabled()) for (const el of records.keys()) schedule(el)
      })
    for (const preference of [opaque, forced, contrast, reduced])
      on(preference, 'change', () => {
        for (const el of records.keys()) pressure(el, 0, true)
      })
  }
  const panelSelector = '.dk-glass-surface,.dk-segments,.dk-tab-list,.dk-dialog,.dk-tooltip'
  const groupSelector = '[data-eu-glass-host="group"]'
  const contentSurface = '[data-eu-glass-host="surface"]'
  const controlSelector =
    '.dk-segments>button,.dk-tab-list>button,.dk-button,.dk-field select,.dk-field input,.eu-glass-switch'
  const states = new Map(),
    mirrors = new WeakMap(),
    rest = [0, 0, 1, 1]
  let gesture = null,
    motionFrame = 0,
    motionTime = 0,
    suppressClick = false
  const bound = (v, a, b) => Math.max(a, Math.min(b, v))
  const dragThreshold = 6
  const customPicker = CSS?.supports('selector(::picker(select))')
  function isEditing(target) {
    if (!(target instanceof Element)) return false
    return !!target.closest('input, textarea') ||
      (target instanceof HTMLElement ? target : target.parentElement)?.isContentEditable
  }
  function motionParts(target, point) {
    if (
      !owns(target) ||
      target.closest('[inert],:disabled,[aria-disabled=true],.eu-glass-switch[data-disabled],.dk-slider-control')
    )
      return []
    // The outer frame carries all its contents. A control grabbed directly
    // gets its own contact spring on top of that inherited movement.
    const host = target.closest('[data-eu-glass-host]')
    if (point && owns(host) && host.matches(groupSelector) && !isEditing(target) && !target.closest('select')) {
      const child = target.closest('button,a[href]')
      return child && child !== host && host.contains(child) ? [host, child] : [host]
    }
    const control = target.closest(controlSelector)
    // A reduced-motion button still rejects a drag released over the button.
    if (!animate || reduced.matches) return control?.matches('.dk-button') ? [control] : []
    if (control?.matches('select[data-dk-picker]')) {
      const anchor = control.parentElement
      if (target.closest('option, optgroup')) return [anchor]
      // Browsers retarget presses on the native popup's padding to the select.
      if (customPicker && point && control.matches(':open')) {
        const box = control.getBoundingClientRect()
        if (point.x < box.left || point.x > box.right ||
          point.y < box.top || point.y > box.bottom) return [anchor]
      }
      return [control]
    }
    // Carry a decorated input and its adornments on one spring. The input is
    // still the native press target for the caret, text selection and scrolling.
    if (control?.matches('.dk-field input'))
      return [owns(host) && host.dataset.euGlassHost === 'field' ? host : control]
    if (control?.matches('.eu-glass-switch')) return [control.querySelector('.dk-switch')].filter(owns)
    const panel = target.closest(panelSelector)
    if (control && panel?.matches('.dk-dialog')) return [control]
    if (!panel && !control) {
      if (host?.matches(contentSurface)) return [host]
      if (host?.matches(groupSelector)) return []
      // Other hosts can contain fixed overlays. Move only the decorative lens.
      const layer = host?.querySelector('[data-eu-glass-layer]')
      return owns(layer) ? [layer] : []
    }
    return [...new Set([panel, control].filter(owns))]
  }
  function getMotion(el) {
    if (states.has(el)) return states.get(el)
    const c = getComputedStyle(el),
      panel = el.matches(panelSelector),
      row = el.matches('[role=option]'),
      group = el.matches(groupSelector),
      large = group || el.matches('.dk-glass-surface,.dk-dialog') || el.matches(contentSurface)
    const peak = panel ? 1.008 : row ? 1.012 : 1.018,
      maxScale = panel ? 1.014 : row ? 1.022 : 1.028
    const state = {
      el,
      host: el.hasAttribute('data-eu-glass-layer') ? el.closest('[data-eu-glass-host]:not([aria-hidden=true])') : el,
      panel,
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
      peak: large ? 1 + Math.min(0.004, 6 / el.offsetWidth) : peak,
      peakY: large ? 1 + Math.min(0.018, 6 / el.offsetHeight) : peak,
      limit: large ? 2.5 : panel ? 4 : 2.5,
      maxScale: large ? 1 + Math.min(0.008, 8 / el.offsetWidth) : maxScale,
      maxScaleY: large ? 1 + Math.min(0.03, 8 / el.offsetHeight) : maxScale,
    }
    states.set(el, state)
    el.setAttribute('data-dk-glass-motion', '')
    return state
  }
  function dropMotion(state) {
    const { el, mirror } = state
    if (state.picker) {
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
    if (state.picker) {
      // The native menu is in the top layer. Move its box independently of its anchor.
      el.style.setProperty('--dk-picker-translate', pose[0] + 'px ' + pose[1] + 'px')
      el.style.setProperty('--dk-picker-scale', pose[2] + ' ' + pose[3])
      return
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
    motionFrame = 0
    const dt = Math.min(0.05, (now - motionTime) / 1000)
    motionTime = now
    let moving = false
    const omega = 36,
      damping = 32,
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
      if (gesture?.dragged && gesture.parts.includes(state)) continue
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
  function beginMotion(target, id, type, x, y) {
    const parts = motionParts(target, type === 'keyboard' ? null : { x, y })
    if (!parts.length) return
    if (gesture) endMotion(null, true)
    // Native selection, links and scrollable panel contents keep ownership
    // of the gesture. They can still pull the spring without a pointer capture.
    const group = parts[0].matches(groupSelector)
    const native = !group && (isEditing(target) || !!target.closest('a[href],[contenteditable=true]')
      || parts.some(el => el.matches('.dk-dialog,.dk-tooltip,[data-eu-glass-layer]') || el.matches(contentSurface)))
    // Reduced motion still distinguishes a drag from a click, without creating a spring.
    const records = animate && !reduced.matches ? parts.map(getMotion) : []
    gesture = {
      id,
      type,
      x,
      y,
      last: performance.now(),
      parts: records,
      native,
      dragged: false,
      moved: false,
      capture: group ? parts[0] : parts.at(-1),
    }
    for (const s of records) {
      s.held = true
      s.target = [s.pose[0], s.pose[1], s.peak, s.peakY]
      s.el.setAttribute('data-dk-glass-contact', '')
    }
    if (records.length) queueMotion()
  }
  // React Aria's portalled controls stop the bubbling press at their Portal.
  // Observe the native contact before that boundary; activation stays with the control.
  on(root, 'pointerdown', (event) => {
    if (!owns(event.target)) return
    suppressClick = false
    if (!event.isPrimary) {
      clearMotion()
      return
    }
    if (event.button !== 0) return
    beginMotion(
      event.target,
      event.pointerId,
      event.pointerType,
      event.clientX,
      event.clientY,
    )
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
        s.base = [...s.pose]
        s.el.setAttribute('data-dk-glass-dragging', '')
      }
    }
    const now = performance.now(),
      dt = bound((now - g.last) / 1000, 0.008, 0.05)
    g.last = now
    for (const s of g.parts) {
      const rubber = (v) =>
        s.limit *
        Math.tanh((Math.sign(v) * Math.max(0, Math.abs(v) - dragThreshold)) / 55)
      const x = bound(s.base[0] + rubber(dx), -s.limit, s.limit),
        y = bound(s.base[1] + rubber(dy), -s.limit, s.limit)
      // Empty chrome carries the frame as one piece. A pull on a control
      // stretches both its spring and the larger frame along the drag axis.
      const next = s.group && g.parts.length === 1 ? [x, y, s.base[2], s.base[3]] : [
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
  on(window, 'pointermove', (event) => moveMotion(event, event.pointerId), { passive: true })
  // A portalled child can consume the release as well as the initial press.
  on(window, 'pointerup', endMotion, { capture: true, passive: true })
  on(window, 'pointercancel', (event) => {
    const g = gesture
    if (g?.id === event.pointerId && g.type === 'touch' && g.dragged) {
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
  on(window, 'blur', () => clearMotion())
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
  watch(root, { childList: true, subtree: true }, (changes) => {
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
  const spot = document.createElement('span')
  spot.className = 'dk-light-spot'
  host.append(spot)
  root.append(host)
  let point = null,
    activeTarget = null,
    surface = null,
    contact = null,
    modal = null
  let frame = 0
  const lightAllowed = () =>
    !reduced.matches && !forced.matches && !contrast.matches && !opaque.matches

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
  function placeLight(target, x, y) {
    const rect = target.getBoundingClientRect()
    // Keep the optical keyline untouched. Only the small masked spot inside
    // this frame samples the actual background under the pointer.
    const left = rect.left + 1, top = rect.top + 1
    const radius = getComputedStyle(target).borderRadius
    Object.assign(host.style, {
      left: left + 'px',
      top: top + 'px',
      width: Math.max(0, rect.width - 2) + 'px',
      height: Math.max(0, rect.height - 2) + 'px',
      borderRadius: radius,
    })
    spot.style.left = x - left + 'px'
    spot.style.top = y - top + 'px'
    host.setAttribute('data-on', '')
  }
  function lightSurface(target) {
    if (!owns(target) || target.closest('option,optgroup,:disabled,[aria-disabled=true],[data-disabled],[inert]')) return null
    if (target.matches('.dk-slider-input'))
      return target.parentElement.querySelector('.dk-slider-thumb')
    const el = target.closest(glassSelector + ',' + controlSelector + ',[data-eu-glass-host]')
    if (el?.matches('.eu-glass-switch')) return el.querySelector('.dk-switch')
    if (el?.matches('.dk-dialog-header > .dk-button')) return el.querySelector('svg') || el
    return owns(el) ? el : null
  }
  function drawLight() {
    frame = 0
    const pos = contact || point
    activeTarget = pos && (document.elementFromPoint(pos.x, pos.y) || contact?.surface)
    surface = contact?.surface || lightSurface(activeTarget)
    if (!surface?.isConnected || !lightAllowed()) {
      host.removeAttribute('data-on')
      return
    }
    lift(surface)
    placeLight(surface, pos.x, pos.y)
  }
  function queue() {
    if ((contact || point) && lightAllowed() && !frame)
      frame = requestAnimationFrame(drawLight)
  }
  function clear(target) {
    if (target && !target.contains(surface) && !target.contains(contact?.surface)) return
    optics?.pressure(contact?.surface || surface, 0, true)
    cancelAnimationFrame(frame)
    frame = 0
    point = null
    activeTarget = null
    surface = null
    contact = null
    host.removeAttribute('data-contact')
    host.removeAttribute('data-on')
  }
  function press(target, x, y, id = 'keyboard') {
    const next = lightSurface(target)
    if (!lightAllowed() || !next) return
    if (x == null || y == null) {
      const rect = next.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    }
    if (contact?.surface && contact.surface !== next) optics?.pressure(contact.surface, 0)
    optics?.pressure(next, 1)
    activeTarget = target
    surface = next
    contact = { surface: next, x, y, id }
    lift(next)
    placeLight(next, x, y)
    host.setAttribute('data-contact', '')
    queue()
  }
  function release(event) {
    if (!contact || (event && contact.id !== event.pointerId)) return
    optics?.pressure(contact.surface, 0)
    contact = null
    host.removeAttribute('data-contact')
    if (!point || !lightAllowed()) host.removeAttribute('data-on')
    else queue()
  }
  // The cursor is native. Only the material light follows page input.
  on(
    document,
    'pointermove',
    (event) => {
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
      point = { x: event.clientX, y: event.clientY }
      queue()
    },
    { passive: true },
  )
  on(
    root,
    'pointerdown',
    (event) => {
      if (!event.isPrimary || !owns(event.target)) return
      if (event.pointerType === 'mouse') {
        point = { x: event.clientX, y: event.clientY }
        activeTarget = event.target
        queue()
      } else {
        clear()
      }
      if (event.button === 0)
        press(event.target, event.clientX, event.clientY, event.pointerId)
    },
    { capture: true, passive: true },
  )
  on(window, 'pointerup', release, { capture: true, passive: true })
  on(window, 'pointercancel', () => clear(), { capture: true, passive: true })
  on(
    window,
    'keyup',
    (event) => {
      if (gesture?.id === 'keyboard' && ['Enter', ' '].includes(event.key)) endMotion()
      if (contact?.id === 'keyboard') release()
    },
    { capture: true, passive: true },
  )
  on(root, 'pointerleave', () => clear(), { passive: true })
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
        (isEditing(event.target) && !event.target.matches('input[role=switch]'))) return
      const target = event.target.closest(controlSelector)
      if (!owns(target)) return
      beginMotion(event.target, 'keyboard', 'keyboard', 0, 0)
      if (gesture) press(target)
    },
    true,
  )
  on(document, 'scroll', queue, { capture: true, passive: true })
  on(
    root,
    'toggle',
    (event) => {
      if (event.target.matches('dialog')) clear()
    },
    true,
  )
  on(window, 'resize', () => clear())
  for (const preference of [fine, reduced, contrast, forced, opaque])
    on(preference, 'change', () => {
      clear()
    })
  pointer = {
    prune: () => { if (surface && !root.contains(surface)) clear() },
    refresh: (target) => {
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

