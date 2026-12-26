'use client'

import { mergeRefs } from '@react-aria/utils'
import { useEffect, useId, useMemo, useRef, useState, type ComponentPropsWithRef } from 'react'
import { digitShift, meterAdvance } from '../lib/digit-alignment.js'

export type CounterMode = 'always' | 'warning'

type Field = Pick<ComponentPropsWithRef<'textarea'>, 'value' | 'defaultValue' | 'ref' | 'maxLength' | 'aria-describedby'>

// Match the browser's maxlength (UTF-16, with CRLF normalized). Let the native
// field own composition, pastes and the caret, even on uncontrolled forms.
function units(value: Field['value']) {
  return String(value ?? '').replace(/\r\n?/g, '\n').length
}

// Anchor each decimal place independently. Retained places can move
// horizontally on a width change without restarting their fade.
function MeterDigits({ digits, center }: { digits: string; center: number }) {
  const scale = digits.length > 2 ? 12 / 14 : 1
  const widths = Array.from(digits, meterAdvance)
  let edge = digitShift(digits, 'bold') * 14 - widths.reduce((sum, width) => sum + width, 0) / 2
  return <g className="eu-meter-digits" fill="currentColor" stroke="none" direction="ltr" textAnchor="middle"
    fontSize="14" transform={`translate(${center} ${center})`}>
    {widths.map((width, index) => {
      const x = (edge + width / 2) * scale
      edge += width
      return <text key={digits.length - index} y="5" style={{ transform: `translateX(${x}px) scale(${scale})` }}>
        <tspan key={digits[index]}>{digits[index]}</tspan>
      </text>
    })}
  </g>
}

export function useTextAreaMeter({ value, defaultValue, maxLength, ref, 'aria-describedby': description, counterMode }: Field & { counterMode?: CounterMode }) {
  const id = useId()
  const local = useRef<HTMLTextAreaElement>(null)
  const [length, setLength] = useState(() => units(defaultValue))
  const limited = maxLength != null && Number.isInteger(maxLength) && maxLength >= 0
  const observe = limited && value == null
  const inputRef = useMemo(() => ref ? mergeRefs(local, ref) : local, [ref])

  useEffect(() => {
    const node = local.current
    if (!observe || !node) return
    const form = node.form
    const sync = () => setLength(node.value.length)
    const reset = () => queueMicrotask(() => { if (local.current === node) sync() })
    sync()
    node.addEventListener('input', sync)
    form?.addEventListener('reset', reset)
    return () => {
      node.removeEventListener('input', sync)
      form?.removeEventListener('reset', reset)
    }
  }, [observe, defaultValue])

  if (!limited) return { ref: inputRef, local, description }
  const left = maxLength - (observe ? length : units(value))
  const ratio = maxLength ? Math.max(0, left / maxLength) : 0
  const hint = left < 0 ? '已超出 ' + -left + ' 个字' : '还可输入 ' + left + ' 个字'
  const digits = String(Math.abs(left))
  const diameter = 32 + Math.max(0, digits.length - 3) * 8
  const center = diameter / 2
  const muted = counterMode === 'warning' && ratio > .1
  return {
    ref: inputRef, local,
    description: muted ? description : [description, id].filter(Boolean).join(' '),
    meter: <span id={id} className="eu-textarea-meter" aria-hidden={muted || undefined} data-state={left <= 0 ? 'full' : ratio <= .1 ? 'low' : undefined} title={hint}>
      {/* The ring and text share one origin, even at fractional grid positions. */}
      <svg aria-hidden="true" viewBox={`0 0 ${diameter} ${diameter}`} fill="none" stroke="currentColor"
        strokeWidth="2.4" style={{ width: diameter / 12 + 'em' }}>
        <circle cx={center} cy={center} r={center - 2} />
        <circle cx={center} cy={center} r={center - 2} transform={`rotate(-90 ${center} ${center})`} strokeLinecap="round"
          pathLength="100" strokeDasharray="100" strokeDashoffset={100 * ratio} />
        <MeterDigits digits={digits} center={center} />
      </svg>
      <span className="eu-meter-description">{hint}</span>
    </span>,
  }
}
