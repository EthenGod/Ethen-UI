'use client'

import { mergeRefs } from '@react-aria/utils'
import { useEffect, useId, useMemo, useRef, useState, type ComponentPropsWithRef } from 'react'

export type CounterMode = 'always' | 'warning'

type Field = Pick<ComponentPropsWithRef<'textarea'>, 'value' | 'defaultValue' | 'ref' | 'maxLength' | 'aria-describedby'>

// Match the browser's maxlength (UTF-16, with CRLF normalized). Let the native
// field own composition, pastes and the caret, even on uncontrolled forms.
function units(value: Field['value']) {
  return String(value ?? '').replace(/\r\n?/g, '\n').length
}

// Open Sans 700 proportional numerals, measured at 10x and normalized to
// 14px. Each row holds advance, left/right bearings, ink area and centroid
// offset from the advance center. No font measurement during input.
const digitMetrics = [
  [8.47, .70, .77, 44, 0],   [7.24, .23, 2.11, 26, .03],
  [7.83, .49, .34, 37, .24], [8.01, .56, .55, 38, .42],
  [8.14, .25, .38, 38, .38], [8.01, .72, .59, 40, -.03],
  [8.43, .71, .62, 43, -.05], [7.48, .18, .10, 30, .30],
  [8.36, .70, .66, 46, -.02], [8.43, .64, .79, 43, .05],
] as const

function opticalShift(digits: string) {
  if (digits.length > 4) return 0
  let width = 0
  let weight = 0
  let moment = 0
  for (const digit of digits) {
    const [advance, , , area, offset] = digitMetrics[Number(digit)]
    moment += area * (width + advance / 2 + offset)
    width += advance
    weight += area
  }
  // Balance the gaps to the ring first. Ink alone pushes a wide, light
  // outer stroke (e.g. the top of 7) too close to the rim.
  const left = digitMetrics[Number(digits[0])][1]
  const right = digitMetrics[Number(digits[digits.length - 1])][2]
  const gaps = (right - left) / 2
  const ink = width / 2 - moment / weight
  return Math.max(-.6, Math.min(.6, .82 * gaps + .18 * ink))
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
  const size = digits.length > 2 ? 12 : 14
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
        <text fill="currentColor" stroke="none" direction="ltr" textAnchor="middle" fontSize={size}
          x={center + opticalShift(digits) * size / 14} y={center + size * 5 / 14}>
          {Array.from(digits, (digit, index) => <tspan key={digits.length - index + ':' + digit}>{digit}</tspan>)}
        </text>
      </svg>
      <span className="eu-meter-description">{hint}</span>
    </span>,
  }
}
