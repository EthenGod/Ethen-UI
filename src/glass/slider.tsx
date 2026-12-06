'use client'

/*! Desktop-UI-Kit GlassRange, GPL-3.0-only. Copyright EthenGod and contributors.
 * Revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b; adapted export and theme motion preference. */
import { useId, useLayoutEffect, useRef } from 'react'
import { useGlassReducedMotion } from './glass.js'
import { pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'

export interface GlassSliderProps {
  label: string
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  name?: string
  disabled?: boolean
  className?: string
}
const cx = (...values: (string | undefined)[]) => values.filter(Boolean).join(' ')

type Drag = {
  id: number; left: number; width: number; min: number; max: number; rtl: boolean; grab: number
  latestX: number; latestAt: number; sampledX: number; sampledAt: number
}

export function GlassSlider({ label, min = 0, max = 100, step = 1, value, name, unit, disabled, className, onValueChange }: GlassSliderProps) {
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
    const win = input.ownerDocument.defaultView!
    const reduced = win.matchMedia?.('(prefers-reduced-motion:reduce)')
    const events = new win.AbortController(), options = { signal: events.signal }
    let displayed = state.current.value, width = 0, frame = 0, dragFrame = 0
    let lensFrame = 0, lensAt = 0, strain = 0, pull = 0, pullUntil = 0
    let pullPending = false
    let drag: Drag | null = null
    let pointerValue: number | undefined, nativeValue: number | undefined
    function paint(n: number) {
      displayed = n
      const progress = Math.max(0, Math.min(1, (n - Number(input.min)) / (Number(input.max) - Number(input.min) || 1)))
      const rtl = drag?.rtl ?? (getComputedStyle(input).direction === 'rtl')
      // Reveal a full-size capsule through the rail clip so its moving cap
      // keeps the same radius at low values and under the refracting thumb.
      fill.style.setProperty('--dk-slider-shift', `${(rtl ? 1 : -1) * (1 - progress) * 100}%`)
      thumb.style.translate = `${(rtl ? 1 - progress : progress) * width}px 0`
    }
    function move(n: number, duration = 180, immediate = false) {
      win.cancelAnimationFrame(frame)
      if (immediate || (reduced?.matches || motion.current) || n === displayed) { paint(n); return }
      const from = displayed, start = win.performance.now()
      const tick = (now: number) => {
        const t = Math.max(0, Math.min(1, (now - start) / duration))
        paint(from + (n - from) * (1 - Math.pow(1 - t, 3)))
        frame = t < 1 ? win.requestAnimationFrame(tick) : 0
      }
      frame = win.requestAnimationFrame(tick)
    }
    function measure() { width = rail.clientWidth; paint(displayed) }
    function clearLens() {
      win.cancelAnimationFrame(lensFrame)
      lensFrame = strain = pull = pullUntil = 0
      pullPending = false
      thumb.style.removeProperty('--eu-slider-strain')
    }
    function shapeFrame(now: number) {
      if (pullPending) {
        pullUntil = now + 55
        pullPending = false
      }
      const destination = now < pullUntil ? pull : 0
      // Movement, a pause and a reversal all start at the last painted value.
      // No moving-state class toggles the geometry or restarts a CSS animation.
      strain += (destination - strain) * (1 - Math.exp(-Math.max(0, Math.min(22, now - lensAt)) / 30))
      lensAt = now
      if (!destination && Math.abs(strain) < .008) { clearLens(); return }
      thumb.style.setProperty('--eu-slider-strain', strain.toFixed(3))
      lensFrame = win.requestAnimationFrame(shapeFrame)
    }
    function deformLens(g: Drag) {
      const delta = g.latestX - g.sampledX
      const interval = Math.max(8, Math.min(64, g.latestAt - g.sampledAt))
      g.sampledX = g.latestX
      g.sampledAt = g.latestAt
      if (!delta || reduced?.matches || motion.current) return
      const now = win.performance.now()
      pull = Math.tanh(delta / interval * .85)
      pullPending = true
      if (!lensFrame) {
        lensAt = now
        lensFrame = win.requestAnimationFrame(shapeFrame)
      }
    }
    function paintDrag() {
      dragFrame = 0
      if (!drag) return
      const g = drag, ratio = Math.max(0, Math.min(1, (g.latestX - g.left - g.grab) / g.width))
      const visual = g.min + (g.rtl ? 1 - ratio : ratio) * (g.max - g.min)
      const step = Number(input.step) || 1
      const steps = Math.min(Math.floor((g.max - g.min) / step + 1e-10), Math.round((visual - g.min) / step))
      const next = Number((g.min + steps * step).toPrecision(14))
      pointerValue = next
      if (next !== state.current.value) state.current.onValueChange(next)
      paint(visual)
      deformLens(g)
    }
    function finish(event?: PointerEvent, cancelled = false) {
      if (!drag || event && event.pointerId !== drag.id) return
      const g = drag
      win.cancelAnimationFrame(dragFrame); dragFrame = 0
      if (!cancelled) { if (event) g.latestX = event.clientX; paintDrag() }
      drag = null
      pullUntil = 0
      pullPending = false
      if (cancelled) clearLens()
      control.classList.remove('is-scrubbing')
      if (cancelled) fill.removeAttribute('data-follow')
      if (input.hasPointerCapture(g.id)) input.releasePointerCapture(g.id)
      move(state.current.value, 120, cancelled)
    }
    input.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || input.disabled) return
      finish(undefined, true); win.cancelAnimationFrame(frame)
      const r = rail.getBoundingClientRect(), min = Number(input.min), max = Number(input.max)
      if (!r.width || min >= max) return
      const rtl = getComputedStyle(input).direction === 'rtl', p = (displayed - min) / (max - min)
      const center = r.left + (rtl ? 1 - p : p) * r.width
      drag = { id: event.pointerId, left: r.left, width: r.width, min, max, rtl, latestX: event.clientX, latestAt: event.timeStamp,
        sampledX: event.clientX, sampledAt: event.timeStamp,
        grab: Math.abs(event.clientX - center) < 21 ? event.clientX - center : 0 }
      // Chrome can retain keyboard-style focus on a range focused by script.
      // A pointer press should not paint that ring on the lens.
      input.setAttribute('data-eu-slider-pointer-focus', '')
      event.preventDefault(); input.focus({ preventScroll: true }); input.setPointerCapture(event.pointerId)
      fill.setAttribute('data-follow', '')
      control.classList.add('is-scrubbing'); paintDrag()
    }, options)
    win.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return
      // Capture can be released while still pending, before the browser can
      // send lostpointercapture for this drag.
      if (!input.hasPointerCapture(drag.id) || pointerPressInterrupted(event, win)) { finish(event, true); return }
      drag.latestX = event.clientX
      drag.latestAt = event.timeStamp
      if (!dragFrame) dragFrame = win.requestAnimationFrame(paintDrag)
    }, { ...options, passive: true, capture: true })
    win.addEventListener('pointerout', event => {
      if (pointerLeftViewport(event, win)) finish(event, true)
    }, { ...options, passive: true, capture: true })
    input.addEventListener('pointerup', event => finish(event), options)
    input.addEventListener('pointercancel', event => finish(event, true), options)
    input.addEventListener('lostpointercapture', event => finish(event, true), options)
    input.addEventListener('input', () => { nativeValue = input.valueAsNumber }, options)
    input.addEventListener('blur', () => input.removeAttribute('data-eu-slider-pointer-focus'), options)
    input.addEventListener('keydown', event => {
      input.removeAttribute('data-eu-slider-pointer-focus')
      if (event.key === 'Escape') finish(undefined, true)
    }, options)
    win.addEventListener('blur', () => finish(undefined, true), options)
    input.ownerDocument.addEventListener('visibilitychange', () => {
      if (input.ownerDocument.hidden) finish(undefined, true)
    }, options)
    win.addEventListener('resize', () => { finish(undefined, true); measure() }, options)
    reduced?.addEventListener('change', () => reflect.current?.(), options)
    const observer = win.ResizeObserver && new win.ResizeObserver(measure)
    observer?.observe(rail); measure()
    reflect.current = () => {
      if (input.disabled) finish(undefined, true)
      if (reduced?.matches || motion.current) clearLens()
      if (!drag) {
        const next = state.current.value, direct = next === nativeValue
        if (direct || next !== pointerValue) fill.removeAttribute('data-follow')
        move(next, 180, direct)
      }
      nativeValue = undefined
    }
    return () => {
      events.abort(); observer?.disconnect(); clearLens()
      win.cancelAnimationFrame(frame); win.cancelAnimationFrame(dragFrame)
      reflect.current = undefined
    }
  }, [])
  return <div className={cx('dk-range', className)} data-disabled={disabled || undefined}>
    <div className="dk-range-heading"><label htmlFor={id}>{label}</label>
      <output aria-hidden="true">{unit ? value + ' ' + unit : value}</output></div>
    <div className="dk-slider-control">
      <span className="dk-slider-rail" aria-hidden="true"><span className="dk-slider-fill-clip">
        <span className="dk-slider-fill" /></span><span className="dk-slider-thumb"><span className="eu-slider-optical-plane" /></span></span>
      <input ref={ref} id={id} className="dk-slider-input" type="range" min={min} max={max} step={step}
        disabled={disabled} name={name} value={value} aria-valuetext={unit ? value + ' ' + unit : undefined}
        onChange={event => onValueChange(event.currentTarget.valueAsNumber)} />
      <div className="dk-slider-endpoints" aria-hidden="true"><span>{min}</span><span>{max}</span></div>
    </div>
  </div>
}
