'use client'

import { mergeRefs } from "../lib/react-tools.js";
import { useId, useMemo, useRef, type ComponentPropsWithoutRef, type Ref } from 'react'
import { TextAreaFrame, type ResizeMode } from '../components/textarea-frame.js'
import { useTextAreaMeter, type CounterMode } from '../components/textarea-meter.js'
import { fieldMessage } from '../components/field-message.js'

interface FieldDetails {
  label: string
  error?: string
  description?: string
  id?: string
  required?: boolean
  'aria-describedby'?: string
}

export function useFieldDetails({ label, error, description, id, required, 'aria-describedby': describedBy }: FieldDetails) {
  const generated = useId()
  const fieldId = id ?? generated
  const details = [describedBy, description && fieldId + '-description', error && fieldId + '-error'].filter(Boolean).join(' ')
  return {
    id: fieldId,
    describedBy: details || undefined,
    label: <label htmlFor={fieldId}>{label}{required && <span className="eu-glass-required" aria-hidden="true">*</span>}</label>,
    messages: <>
      {description && <div id={fieldId + '-description'} className="dk-muted">{description}</div>}
      {error && <div id={fieldId + '-error'} className="dk-error">{fieldMessage(error)}</div>}
    </>,
  }
}

export interface GlassTextAreaProps extends ComponentPropsWithoutRef<'textarea'>, FieldDetails {
  ref?: Ref<HTMLTextAreaElement>
  /** Show remaining length without truncating the text. */
  characterLimit?: number
  counterMode?: CounterMode
  resize?: ResizeMode
}

export function GlassTextArea({ label, error, description, className, characterLimit, counterMode, resize, rows = 3, ...props }: GlassTextAreaProps) {
  const field = useFieldDetails({ label, error, description, ...props })
  const { ref, local, description: describedBy, meter } = useTextAreaMeter({
    ...props, counterMode, maxLength: characterLimit ?? props.maxLength, 'aria-describedby': field.describedBy,
  })
  return <div className={className ? 'dk-field ' + className : 'dk-field'}>
    {field.label}
    <TextAreaFrame resize={resize} input={local} value={props.value}>
      <textarea {...props} ref={ref} id={field.id} rows={rows} aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy} />
    </TextAreaFrame>
    {meter}
    {field.messages}
  </div>
}

export interface GlassCheckboxProps extends FieldDetails {
  /** A mixed parent requests true on activation, and submits no form value. */
  checked?: boolean | 'mixed'
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  name?: string
  value?: string
  disabled?: boolean
  form?: string
  autoFocus?: boolean
  ref?: Ref<HTMLInputElement>
  className?: string
}

export function GlassCheckbox({ label, description, error, className, checked, onCheckedChange, ref, ...props }: GlassCheckboxProps) {
  const field = useFieldDetails({ label, error, description, ...props })
  const mixed = checked === 'mixed'
  const missedTouch = useRef(false)
  const inputRef = useMemo(() => {
    const sync = (input: HTMLInputElement | null) => { if (input) input.indeterminate = mixed }
    return ref ? mergeRefs(sync, ref) : sync
  }, [mixed, ref])
  return <div className={['eu-glass-checkbox', className].filter(Boolean).join(' ')}
    onPointerDownCapture={event => {
      // Chromium may retarget the initial contact to a nearby input. WebKit
      // may retarget just the click. Check the original point on the row.
      const { currentTarget, pointerType, clientX, clientY } = event
      const root = currentTarget.getRootNode() as Document | ShadowRoot
      missedTouch.current = pointerType === 'touch' &&
        !root.elementFromPoint(clientX, clientY)?.matches('.eu-glass-checkbox .eu-row-check input')
      if (missedTouch.current && event.target instanceof HTMLInputElement) {
        event.preventDefault()
        event.stopPropagation()
      }
    }}>
    <div>
      <span id={field.id + '-label'}>{label}{props.required && <span className="eu-glass-required" aria-hidden="true">*</span>}</span>
      {field.messages}
    </div>
    <span className="eu-row-check">
      <input {...props} ref={inputRef} type="checkbox" id={field.id} aria-labelledby={field.id + '-label'} checked={mixed ? false : checked}
        aria-describedby={field.describedBy} aria-invalid={error ? true : undefined}
        onClickCapture={event => {
          if (missedTouch.current && event.detail > 0) {
            event.preventDefault()
            event.stopPropagation()
          }
          missedTouch.current = false
        }}
        onChange={event => {
          // Activation clears the native flag even if the parent declines the change.
          if (mixed) event.currentTarget.indeterminate = true
          onCheckedChange?.(event.currentTarget.checked)
        }} />
      <span aria-hidden="true">
        <svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d={mixed ? 'M3 7h8' : 'M2 7 5.25 10.25 12 3.5'} pathLength="1" />
        </svg>
      </span>
    </span>
  </div>
}
