'use client'

import { mergeRefs } from '@react-aria/utils'
import { useEffect, useId, useMemo, useRef, useState, type ComponentPropsWithRef, type CSSProperties } from 'react'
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
function MeterDigits({ digits }: { digits: string }) {
  // Keep the exact baseline while crossing 99. Scaling the block axis makes
  // the rasterized baseline jump by a pixel when the transition settles.
  const scale = digits.length > 2 ? .88 : 1
  const widths = Array.from(digits, meterAdvance)
  let edge = digitShift(digits, 'bold') * 14 - widths.reduce((sum, width) => sum + width, 0) / 2
  return <g className="eu-meter-digits" fill="currentColor" stroke="none" direction="ltr" textAnchor="middle"
    fontSize="14">
    {widths.map((width, index) => {
      const x = (edge + width / 2) * scale
      edge += width
      return <text key={digits.length - index} y="5" style={{ transform: `translateX(${x}px) scaleX(${scale})` }}>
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
  const wide = digits.length > 3
  const width = wide ? 44 + 8 * (digits.length - 4) : 32
  const radius = wide ? 9 : 14
  // SVG rectangles start at the top left tangent. Move the dash origin
  // to the middle of the top edge so the progress always starts at noon.
  const straight = width - 4 - 2 * radius
  const perimeter = 2 * (straight + 28 - 2 * radius + Math.PI * radius)
  const start = -50 * straight / perimeter
  const muted = counterMode === 'warning' && ratio > .1
  return {
    ref: inputRef, local,
    description: muted ? description : [description, id].filter(Boolean).join(' '),
    meter: <span id={id} className="eu-textarea-meter" style={{ '--eu-meter-width': width + 'px' } as CSSProperties}
      aria-hidden={muted || undefined} data-state={left <= 0 ? 'full' : ratio <= .1 ? 'low' : undefined} title={hint}>
      {/* The ring and text share one origin, even at fractional grid positions. */}
      <svg aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" width="32" height="32">
        <rect x="2" y="2" height="28" rx={radius} />
        <rect x="2" y="2" height="28" rx={radius} strokeLinecap="round" pathLength="100"
          strokeDasharray={`${100 * (1 - ratio)} ${100 * ratio}`} strokeDashoffset={start} opacity={ratio === 1 ? 0 : 1} />
        <MeterDigits digits={digits} />
      </svg>
      <span className="eu-meter-description">{hint}</span>
    </span>,
  }
}
