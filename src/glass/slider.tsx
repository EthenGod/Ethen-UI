'use client'

/*! Desktop-UI-Kit GlassRange, GPL-3.0-only. Copyright EthenGod and contributors.
 * Revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b; adapted export and theme motion preference. */
import { useId, useLayoutEffect, useRef } from 'react'
import { useGlassReducedMotion } from './glass.js'
import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'
import { bendLens, type LensAxis } from './lens-spring.js'

export interface GlassSliderProps {
  label: string
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  /** Keep the accessible name when the surrounding UI already identifies the control. */
  hideLabel?: boolean
  name?: string
  disabled?: boolean
  className?: string
}
const cx = (...values: (string | undefined)[]) => values.filter(Boolean).join(' ')

type Drag = {
  id: number; left: number; width: number; min: number; max: number; step: number; grab: number; touch: boolean
  kind: 'thumb' | 'track' | 'drag'
  startX: number; startY: number; x: number; y: number; time: number
  sampleX: number; sampleY: number; sampleTime: number
  edge: number; lift: number; horizontalTouch?: boolean; sent?: number
  handoff?: { offset: number; lastFrame: number; elapsed: number }
}
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const ease = (progress: number) => progress * progress * (3 - 2 * progress)

export function GlassSlider({ label, min = 0, max = 100, step = 1, value, name, unit, hideLabel, disabled, className, onValueChange }: GlassSliderProps) {
  const id = useId()
  const themeReduced = useGlassReducedMotion()
  const motion = useRef(themeReduced)
  motion.current = themeReduced
  const ref = useRef<HTMLInputElement>(null)
  const state = useRef({ value, onValueChange })
  const reflect = useRef<() => void>(undefined)
  useLayoutEffect(() => {
    state.current = { value, onValueChange }
  }, [value, onValueChange])
  useLayoutEffect(() => { reflect.current?.() }, [value, min, max, step, disabled, themeReduced])
  useLayoutEffect(() => {
    const input = ref.current!, control = input.parentElement!, rail = control.firstElementChild as HTMLElement
    const fill = rail.querySelector<HTMLElement>('.dk-slider-fill')!, thumb = rail.lastElementChild as HTMLElement
    const hit = control.querySelector<HTMLElement>('.eu-slider-hit')!
    const win = input.ownerDocument.defaultView!
    const reduced = win.matchMedia?.('(prefers-reduced-motion:reduce)')
    const events = new win.AbortController(), options = { signal: events.signal }
    let displayed = state.current.value, width = 0, rtl = false
    let paintedShift = NaN, paintedCenter = NaN
    let frame = 0, destination = displayed, dragFrame = 0, lensFrame = 0, lensAt = 0
    let impulseX = 0, impulseY = 0, impulseUntil = 0
    const horizontal: LensAxis = { strain: 0, velocity: 0 }, vertical: LensAxis = { strain: 0, velocity: 0 }
    let drag: Drag | null = null
    let pointerValue: number | undefined, nativeValue: number | undefined

    const canAnimate = () => !reduced?.matches && !motion.current
    const rightToLeft = () => win.getComputedStyle(input).direction === 'rtl'
    function paint(n: number) {
      displayed = n
      const progress = clamp((n - Number(input.min)) / (Number(input.max) - Number(input.min) || 1), 0, 1)
      // Reveal a full-size capsule through the rail clip so its moving cap
      // keeps the same radius at low values and under the refracting thumb.
      const shift = (rtl ? 1 : -1) * (1 - progress) * 100
      const center = (rtl ? 1 - progress : progress) * width
      if (shift !== paintedShift) {
        paintedShift = shift
        fill.style.setProperty('--dk-slider-shift', shift + '%')
      }
      if (center !== paintedCenter) {
        paintedCenter = center
        thumb.style.translate = center + 'px 0'
      }
    }
    function stopMove() {
      win.cancelAnimationFrame(frame)
      frame = 0
    }
    function move(n: number, duration = 190, immediate = false) {
      const instant = immediate || !canAnimate()
      if (!instant && frame && destination === n) return
      stopMove()
      rtl = rightToLeft()
      destination = n
      if (instant || n === displayed) { paint(n); return }
      const from = displayed
      let elapsed = 0, lastFrame = win.performance.now()
      const tick = (now: number) => {
        // A slow optical frame must not spend the whole position transition.
        elapsed += clamp(now - lastFrame, 0, 32)
        lastFrame = now
        const t = Math.min(1, elapsed / duration)
        paint(from + (n - from) * ease(t))
        frame = t < 1 ? win.requestAnimationFrame(tick) : 0
      }
      frame = win.requestAnimationFrame(tick)
    }
    function measure(next = rail.clientWidth, direction = rightToLeft()) {
      const reversed = direction !== rtl
      if (drag && (next !== width || reversed)) finish(undefined, true)
      width = next
      rtl = direction
      if (reversed) {
        // The endpoints have already swapped. A pending seek belongs to the
        // old axis, so present the controlled value immediately on the new one.
        stopMove()
        fill.removeAttribute('data-follow')
        paint(state.current.value)
        return
      }
      paint(displayed)
    }

    function clearLens() {
      win.cancelAnimationFrame(lensFrame)
      lensFrame = impulseX = impulseY = impulseUntil = 0
      horizontal.strain = horizontal.velocity = vertical.strain = vertical.velocity = 0
      thumb.style.removeProperty('--eu-slider-strain-x')
      thumb.style.removeProperty('--eu-slider-strain-y')
    }
    function shapeFrame(now: number) {
      const activeImpulse = now < impulseUntil
      const x = clamp((drag?.edge ?? 0) + (activeImpulse ? impulseX : 0), -1, 1)
      const y = clamp((drag?.lift ?? 0) + (activeImpulse ? impulseY : 0), -1, 1)
      const elapsed = clamp(now - lensAt, 0, 32)
      const steps = Math.max(1, Math.ceil(elapsed / 8))
      const dt = elapsed / steps / 1000
      for (let index = 0; index < steps; index++) {
        bendLens(horizontal, x, dt)
        bendLens(vertical, y, dt)
      }
      lensAt = now
      // Only the local aperture is deformed. Its backdrop plane keeps the
      // same sampling dimensions through every motion and pause.
      thumb.style.setProperty('--eu-slider-strain-x', clamp(horizontal.strain, -1, 1).toFixed(3))
      thumb.style.setProperty('--eu-slider-strain-y', clamp(vertical.strain, -1, 1).toFixed(3))
      const settled = !activeImpulse && Math.abs(horizontal.strain - x) + Math.abs(vertical.strain - y) < .010 &&
        Math.abs(horizontal.velocity) + Math.abs(vertical.velocity) < .065
      if (settled && !x && !y) clearLens()
      else lensFrame = settled ? 0 : win.requestAnimationFrame(shapeFrame)
    }
    function deformLens(g: Drag, offset: number) {
      if (!canAnimate()) return
      const dx = g.x - g.sampleX, dy = g.y - g.sampleY
      const interval = clamp(g.time - g.sampleTime, 8, 56)
      g.sampleX = g.x
      g.sampleY = g.y
      g.sampleTime = g.time
      g.edge = Math.tanh((offset - clamp(offset, 0, g.width)) / 31)
      g.lift = Math.tanh((g.y - g.startY) / 39)
      if (!dx && !dy) return
      const now = win.performance.now()
      impulseX = .79 * Math.tanh(dx / interval * 1.4)
      impulseY = .32 * Math.tanh(dy / interval * 1.2)
      impulseUntil = now + 58
      if (!lensFrame) {
        lensAt = now
        lensFrame = win.requestAnimationFrame(shapeFrame)
      }
    }
    function valueAt(g: Drag, offset: number) {
      const progress = clamp(offset / g.width, 0, 1)
      return g.min + (rtl ? 1 - progress : progress) * (g.max - g.min)
    }
    function choose(g: Drag, position: number) {
      const steps = Math.min(Math.floor((g.max - g.min) / g.step + 1e-10), Math.round((position - g.min) / g.step))
      const next = Number((g.min + steps * g.step).toPrecision(14))
      const last = g.sent
      g.sent = pointerValue = next
      if (next !== state.current.value && next !== last) state.current.onValueChange(next)
    }
    function horizontalIntent(g: Drag, x: number, y: number) {
      const dx = Math.abs(x - g.startX), dy = Math.abs(y - g.startY)
      return dx > 2 && dx > dy * 1.25
    }
    function paintDrag(now = win.performance.now()) {
      dragFrame = 0
      if (!drag) return
      if (input.matches(':disabled')) { finish(undefined, true); return }
      const g = drag, offset = g.x - g.left - g.grab
      if (g.touch && !g.horizontalTouch) {
        if (!horizontalIntent(g, g.x, g.y)) return
        g.horizontalTouch = true
      }
      const target = valueAt(g, offset)
      if (g.kind !== 'drag') {
        const dx = Math.abs(g.x - g.startX), dy = Math.abs(g.y - g.startY)
        if (g.kind === 'track' ? dx < 4 : dx + dy < 1) return
        if (g.kind === 'track' && frame) {
          // Keep the exact painted position when the pointer takes over a
          // track seek. Follow its movement while the remaining gap eases out.
          stopMove()
          g.handoff = { offset: displayed - target, lastFrame: now, elapsed: 0 }
        }
        g.kind = 'drag'
        fill.setAttribute('data-follow', '')
      }
      choose(g, target)
      let progress = 1
      if (g.handoff && canAnimate()) {
        g.handoff.elapsed += clamp(now - g.handoff.lastFrame, 0, 32)
        g.handoff.lastFrame = now
        progress = Math.min(1, g.handoff.elapsed / 135)
      }
      paint(target + (g.handoff?.offset ?? 0) * (1 - ease(progress)))
      deformLens(g, offset)
      if (progress < 1) dragFrame = win.requestAnimationFrame(paintDrag)
      else g.handoff = undefined
    }
    function finish(event?: PointerEvent, cancelled = false) {
      if (!drag || event && event.pointerId !== drag.id) return
      const g = drag
      cancelled ||= input.matches(':disabled')
      win.cancelAnimationFrame(dragFrame)
      dragFrame = 0
      if (!cancelled && event) {
        g.x = event.clientX
        g.y = event.clientY
        g.time = event.timeStamp
        if (g.kind === 'track' && Math.abs(g.y - g.startY) < 9) choose(g, valueAt(g, g.x - g.left))
        // A short flick can release the lens before its first scheduled frame.
        else if (g.kind === 'drag' || (g.kind === 'thumb' && g.x !== g.startX)) paintDrag()
      }
      win.cancelAnimationFrame(dragFrame)
      dragFrame = 0
      drag = null
      stopTracking()
      impulseUntil = 0
      if (cancelled) clearLens()
      else if (!lensFrame && (horizontal.strain || vertical.strain)) {
        lensAt = win.performance.now()
        lensFrame = win.requestAnimationFrame(shapeFrame)
      }
      control.classList.remove('is-scrubbing')
      if (cancelled || g.kind === 'track') fill.removeAttribute('data-follow')
      if (input.hasPointerCapture(g.id)) input.releasePointerCapture(g.id)
      // A valid release commits the value; a cancelled track preview returns
      // to the controlled value without a change event.
      move(state.current.value, g.kind === 'drag' || cancelled ? 120 : 190, cancelled && g.kind !== 'track')
    }
    // Native ranges may still commit from touchstart after a cancelled
    // pointerdown. Hit the pointer layer and retain the range for focus,
    // keyboard, forms and the subsequent pointer capture.
    hit.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || input.matches(':disabled')) return
      finish(undefined, true)
      stopMove()
      const r = rail.getBoundingClientRect(), min = Number(input.min), max = Number(input.max)
      if (!r.width || min >= max) return
      rtl = rightToLeft()
      const p = (displayed - min) / (max - min)
      const center = r.left + (rtl ? 1 - p : p) * r.width
      const { clientX: x, clientY: y, timeStamp: time } = event
      const grab = Math.abs(x - center) < 21
      drag = {
        id: event.pointerId, left: r.left, width: r.width, min, max, step: Number(input.step) || 1,
        grab: grab ? x - center : 0, touch: event.pointerType === 'touch', kind: grab ? 'thumb' : 'track',
        startX: x, startY: y, x, y, time, sampleX: x, sampleY: y, sampleTime: time, edge: 0, lift: 0,
      }
      // Chrome can retain keyboard-style focus on a range focused by script.
      // A pointer press should not paint that ring on the lens.
      input.setAttribute('data-eu-slider-pointer-focus', '')
      event.preventDefault()
      input.focus({ preventScroll: true })
      input.setPointerCapture(event.pointerId)
      startTracking()
      control.classList.add('is-scrubbing')
      if (!grab) {
        fill.removeAttribute('data-follow')
        move(valueAt(drag, x - r.left))
      }
    }, options)
    hit.addEventListener('touchmove', event => {
      const g = drag, touch = event.touches[0]
      if (!g?.touch || event.touches.length !== 1) return
      // Claim only horizontal intent. Otherwise a native scroll gesture
      // can start even without page travel and swallow the next tap.
      if (g.horizontalTouch || horizontalIntent(g, touch.clientX, touch.clientY)) {
        g.horizontalTouch = true
        if (event.cancelable) event.preventDefault()
      }
    }, { ...options, passive: false })
    function trackPointer(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return
      // Capture can be released while still pending, before the browser can
      // send lostpointercapture for this drag.
      if (!input.hasPointerCapture(drag.id) || pointerPressInterrupted(event, win)) { finish(event, true); return }
      drag.x = event.clientX
      drag.y = event.clientY
      drag.time = event.timeStamp
      if (!dragFrame) dragFrame = win.requestAnimationFrame(paintDrag)
    }
    function trackExit(event: PointerEvent) {
      if (pointerLeftViewport(event, win)) finish(event, true)
    }
    // The captured pointer still crosses the window boundary. Only its owner
    // should receive those high-frequency events, not every mounted slider.
    function startTracking() {
      win.addEventListener('pointermove', trackPointer, { passive: true, capture: true })
      win.addEventListener('pointerout', trackExit, { passive: true, capture: true })
    }
    function stopTracking() {
      win.removeEventListener('pointermove', trackPointer, true)
      win.removeEventListener('pointerout', trackExit, true)
    }
    input.addEventListener('pointerup', event => {
      // Release can arrive before the size observer reports the new axis.
      if (drag?.id === event.pointerId && rightToLeft() !== rtl) measure()
      else finish(event)
    }, options)
    input.addEventListener('pointercancel', event => finish(event, true), options)
    input.addEventListener('lostpointercapture', event => finish(event, true), options)
    input.addEventListener('input', () => { nativeValue = input.valueAsNumber }, options)
    input.addEventListener('blur', () => input.removeAttribute('data-eu-slider-pointer-focus'), options)
    input.addEventListener('keydown', event => {
      input.removeAttribute('data-eu-slider-pointer-focus')
      if (event.key === 'Escape' && drag) finish(undefined, true)
    }, options)
    win.addEventListener('blur', () => finish(undefined, true), options)
    input.ownerDocument.addEventListener('visibilitychange', () => {
      if (input.ownerDocument.hidden) finish(undefined, true)
    }, options)
    reduced?.addEventListener('change', () => reflect.current?.(), options)
    const observer = win.ResizeObserver && new win.ResizeObserver(entries => {
      // All measurements are from one layout. Reading clientWidth or computed
      // styles here would flush the previous slider's writes on a long form.
      let next = width, direction = rtl
      for (const { target, contentRect } of entries) {
        // The fill resolves percentages against the fractional CSS box.
        // Rounding here offsets the lens on tracks sized by a text readout.
        if (target === rail) next = contentRect.width
        else if (contentRect.height) direction = !contentRect.width
      }
      measure(next, direction)
    })
    if (observer) {
      observer.observe(rail)
      observer.observe(hit.firstElementChild!)
    } else measure()
    win.addEventListener('resize', () => {
      finish(undefined, true)
      if (!observer) measure()
    }, options)
    reflect.current = () => {
      if (drag && (input.matches(':disabled') || drag.min !== Number(input.min) || drag.max !== Number(input.max) ||
        drag.step !== (Number(input.step) || 1))) finish(undefined, true)
      if (!canAnimate()) {
        clearLens()
        if (drag && (frame || drag.handoff)) {
          stopMove()
          drag.handoff = undefined
          paint(valueAt(drag, drag.x - drag.left - drag.grab))
        }
      }
      if (!drag) {
        const next = state.current.value, direct = next === nativeValue
        if (direct || next !== pointerValue) fill.removeAttribute('data-follow')
        move(next, 180, direct)
      }
      nativeValue = undefined
    }
    return () => {
      stopTracking(); events.abort(); observer?.disconnect(); clearLens()
      win.cancelAnimationFrame(frame); win.cancelAnimationFrame(dragFrame)
      reflect.current = undefined
    }
  }, [])
  const format = (n: number) => unit ? n + ' ' + unit : String(n)
  return <div className={cx('dk-range', className)} data-disabled={disabled || undefined}>
    {!hideLabel && <label htmlFor={id}>{label}</label>}
    <div className="dk-slider-control">
      <span className="dk-slider-rail" aria-hidden="true"><span className="dk-slider-fill-clip">
        <span className="dk-slider-fill" /></span><span className="dk-slider-thumb"><span className="eu-slider-optical-plane" /></span></span>
      <input ref={ref} id={id} className="dk-slider-input" type="range" min={min} max={max} step={step}
        aria-label={hideLabel ? label : undefined} disabled={disabled} name={name} value={value} aria-valuetext={unit ? format(value) : undefined}
        onChange={event => onValueChange(event.currentTarget.valueAsNumber)} />
      <span className="eu-slider-hit" aria-hidden="true"><span className="eu-glass-direction" /></span>
    </div>
    <output aria-hidden="true" data-min={format(min)} data-max={format(max)}>
      <span>{format(value)}</span>
    </output>
  </div>
}
