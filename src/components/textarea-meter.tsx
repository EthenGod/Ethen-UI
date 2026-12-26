'use client'

import { mergeRefs } from '@react-aria/utils'
import { useEffect, useId, useMemo, useRef, useState, type ComponentPropsWithRef } from 'react'

type Field = Pick<ComponentPropsWithRef<'textarea'>, 'value' | 'defaultValue' | 'ref' | 'maxLength' | 'aria-describedby'>

// Match the browser's maxlength (UTF-16, with CRLF normalized). Let the native
// field own composition, pastes and the caret, even on uncontrolled forms.
function units(value: Field['value']) {
  return String(value ?? '').replace(/\r\n?/g, '\n').length
}

export function useTextAreaMeter({ value, defaultValue, maxLength, ref, 'aria-describedby': description }: Field) {
  const id = useId()
  const local = useRef<HTMLTextAreaElement>(null)
  const [length, setLength] = useState(() => units(defaultValue))
  const limited = maxLength != null && Number.isInteger(maxLength) && maxLength >= 0
  const observe = limited && value == null
  const inputRef = useMemo(() => observe ? mergeRefs(local, ref) : ref, [observe, ref])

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

  if (!limited) return { ref, description }
  const left = Math.max(0, maxLength - (observe ? length : units(value)))
  const ratio = maxLength ? Math.min(left / maxLength, 1) : 0
  return {
    ref: inputRef,
    description: [description, id].filter(Boolean).join(' '),
    meter: <span id={id} className="eu-textarea-meter" data-low={ratio <= .1 || undefined}
      title={'还可输入 ' + left + ' 个字'}>
      <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M9 28.12a14 14 0 1 1 14 0" />
        <path d="M9 28.12a14 14 0 1 1 14 0" pathLength="100" strokeDasharray="100" strokeDashoffset={100 * ratio} />
      </svg>
      <span className="eu-meter-description">还可输入 {left} 个字</span>
      <span aria-hidden="true">{left}</span>
    </span>,
  }
}
