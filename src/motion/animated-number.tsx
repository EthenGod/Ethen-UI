'use client'

/*! Original API adapted from Motion Primitives animated-number.tsx, MIT, Copyright (c) 2024 ibelick.
 * Upstream revision 120f64f6ca60348e251f929e9c81f11ccbe45eda; see SOURCES.md. */
import { useLayoutEffect, useMemo, useRef, type ComponentPropsWithoutRef } from 'react'
import { useReducedMotionPreference } from './provider.js'

export interface NumberSpring {
  stiffness?: number
  damping?: number
  mass?: number
  restSpeed?: number
  restDelta?: number
  velocity?: number
  /** Duration in milliseconds; visualDuration in seconds. Physical options take priority. */
  duration?: number
  visualDuration?: number
  bounce?: number
}

export interface AnimatedNumberProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  value: number
  springOptions?: NumberSpring
  locales?: Intl.LocalesArgument
  format?: Intl.NumberFormatOptions
}

type Sample = { x: number; v: number }

// Evaluate the damped oscillator from the last committed sample. This keeps
// position and velocity continuous on retargets, including dropped frames.
function advance({x, v}: Sample, target: number, t: number, omega: number, decay: number): Sample {
  const d = x - target
  const diff = omega * omega - decay * decay
  const freq = Math.sqrt(Math.abs(diff))
  let c: number, s: number
  if (diff < -1e-6) {
    const slow = Math.exp((-decay + freq) * t)
    const fast = Math.exp((-decay - freq) * t)
    c = (slow + fast) / 2
    s = (slow - fast) / (2 * freq)
  } else {
    const attenuation = Math.exp(-decay * t)
    c = attenuation * Math.cos(freq * t)
    s = attenuation * (freq > 1e-3 ? Math.sin(freq * t) / freq : t)
  }
  return {x: target + c * d + s * (v + decay * d), v: c * v - s * (omega * omega * d + decay * v)}
}

export function AnimatedNumber({ value, className, springOptions, locales, format, ...props }: AnimatedNumberProps) {
  const reduced = useReducedMotionPreference()
  const formatter = useMemo(() => new Intl.NumberFormat(locales, format ?? { maximumFractionDigits: 0 }), [locales, format])
  const finalDisplay = formatter.format(value)
  const sample = useRef({x:value, v:0})
  const output = useRef<HTMLSpanElement>(null)
  const { mass = 1, damping, stiffness, restSpeed = .01, restDelta = .005,
    duration, visualDuration, velocity = 0, bounce = 0 } = springOptions ?? {}

  useLayoutEffect(() => {
    const node = output.current!
    const write = (x: number) => {
      const text = formatter.format(x)
      if (text !== node.textContent) node.textContent = text
    }
    const finish = () => {
      sample.current = {x:value, v:0}
      write(value)
    }
    const seconds = visualDuration ?? (duration === undefined ? undefined : duration / 1000)
    const timed = seconds !== undefined && stiffness === undefined && damping === undefined
    const omega = timed ? 6 / seconds : Math.sqrt((stiffness ?? 170) / mass)
    const decay = timed || (bounce && damping === undefined)
      ? omega * Math.max(.05, 1 - bounce) : (damping ?? 26) / (2 * mass)
    const start = {...sample.current}
    if (reduced || !Number.isFinite(start.x) || !Number.isFinite(value) || !Number.isFinite(omega + decay)
      || omega <= 0 || decay < 0 || mass <= 0 || (start.x === value && !start.v)
      || typeof requestAnimationFrame === 'undefined') return finish()

    if (!start.v) start.v = velocity
    write(start.x)
    const began = performance.now()
    const limit = timed ? seconds * 2.5 : 10
    let frame: number
    function tick(now: number) {
      const elapsed = Math.max(0, now - began) / 1000
      const next = advance(start, value, elapsed, omega, decay)
      if (elapsed >= limit || !Number.isFinite(next.x + next.v) ||
        (Math.abs(next.v) <= Math.abs(restSpeed) && Math.abs(next.x - value) <= Math.abs(restDelta))) return finish()
      sample.current = next
      write(next.x)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, formatter, reduced, damping, stiffness, mass, velocity, bounce, restSpeed, restDelta, duration, visualDuration])
  return (
    <span {...props} className={['eu-animated-number', className].filter(Boolean).join(' ')}>
      <span className="eu-motion-sr-only">{finalDisplay}</span>
      <span ref={output} aria-hidden="true">{finalDisplay}</span>
    </span>
  )
}
