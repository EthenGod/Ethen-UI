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

// Area and horizontal centroid of 0–9 in the bundled Open Sans 700.
// Measured once at 10x, normalized to a 14px em and an 8px digit advance.
// Blend ink and advance centers. The cap keeps fallback fonts and sparse
// pairs like 18/81 close to geometric center, without a layout read per key.
const digitInk = [
  [44, 0], [26, .3], [37, .2], [38, .4], [38, .4],
  [39, 0], [42, -.1], [30, .25], [46, 0], [42, .1],
] as const

function opticalShift(digits: string) {
  if (digits.length > 4) return
  let weight = 0
  let moment = 0
  for (let i = 0; i < digits.length; i++) {
    const [area, offset] = digitInk[Number(digits[i])]
    moment += area * ((i - (digits.length - 1) / 2) * 8 + offset)
    weight += area
  }
  return Math.max(-.6, Math.min(.6, -.6 * moment / weight)) / 14 + 'em'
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
  const muted = counterMode === 'warning' && ratio > .1
  return {
    ref: inputRef, local,
    description: muted ? description : [description, id].filter(Boolean).join(' '),
    meter: <span id={id} className="eu-textarea-meter" aria-hidden={muted || undefined} data-state={left <= 0 ? 'full' : ratio <= .1 ? 'low' : undefined} title={hint}>
      <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.4">
        <circle cx="16" cy="16" r="14" />
        <circle cx="16" cy="16" r="14" transform="rotate(-90 16 16)" strokeLinecap="round"
          pathLength="100" strokeDasharray="100" strokeDashoffset={100 * ratio} />
      </svg>
      <span className="eu-meter-description">{hint}</span>
      <span aria-hidden="true" dir="ltr" style={{ left: opticalShift(digits) }}>{Array.from(digits, (digit, index) =>
        <span key={digits.length - index + ':' + digit}>{digit}</span>)}</span>
    </span>,
  }
}
