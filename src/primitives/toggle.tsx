'use client'
import { useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type CSSProperties, type ReactNode } from 'react'
import { useDirection } from './direction.js'
import { classes, useValue } from './state.js'

export interface ToggleProps extends Omit<ComponentPropsWithRef<'button'>, 'type' | 'aria-pressed'> {
  pressed?: boolean
  defaultPressed?: boolean
  onPressedChange?: (pressed: boolean) => void
}
export function Toggle({ pressed, defaultPressed = false, onPressedChange, onClick, className, ...props }: ToggleProps) {
  const [active, setActive] = useValue(pressed, defaultPressed, onPressedChange)
  return <button {...props} type="button" className={classes('eu-toggle', className)} aria-pressed={active}
    onClick={e => { onClick?.(e); if (!e.defaultPrevented) setActive(!active) }} />
}

export interface ToggleOption {
  value: string
  label: ReactNode
  icon?: ReactNode
  accessibleLabel?: string
  disabled?: boolean
}
interface Group {
  label: string
  options: readonly ToggleOption[]
  orientation?: 'horizontal' | 'vertical'
  disabled?: boolean
  className?: string
  name?: string
}
export type ToggleGroupProps = Group & (
  | { multiple: true; value?: readonly string[]; defaultValue?: readonly string[]; onValueChange?: (value: string[]) => void }
  | {
      multiple?: false
      required: true
      value?: string
      defaultValue?: string
      onValueChange?: (value: string) => void
      /** Use manual activation for controls that replace a view or change a live preview. */
      activationMode?: 'automatic' | 'manual'
    }
  | { multiple?: false; required?: false; value?: string | null; defaultValue?: string | null; onValueChange?: (value: string | null) => void }
)

export function ToggleGroup(props: ToggleGroupProps) {
  const { label, options, orientation = 'horizontal', disabled, className, name } = props
  const rtl = useDirection() === 'rtl'
  const root = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<string>()
  const [draft, setDraft] = useState(props.defaultValue)
  useLayoutEffect(() => {
    const form = root.current?.closest('form')
    if (!form || props.value !== undefined) return
    const reset = (event: Event) => {
      queueMicrotask(() => {
        if (event.defaultPrevented || !root.current) return
        setDraft(props.defaultValue)
        setTab(undefined)
      })
    }
    form.addEventListener('reset',reset)
    return () => form.removeEventListener('reset',reset)
  }, [props.value, props.defaultValue])
  const value = props.value === undefined ? draft : props.value
  const radio = !props.multiple && !!props.required
  const manual = radio && props.activationMode === 'manual'
  const enabled = options.filter(o => !o.disabled)
  const selected = new Set(Array.isArray(value) ? value : typeof value === 'string' ? [value] : [])
  if (radio && props.value === undefined && !enabled.some(o => selected.has(o.value)) && enabled.length) {
    selected.clear()
    selected.add(enabled[0].value)
  }
  const index = options.findIndex(o => selected.has(o.value))
  const firstSelected = enabled.find(o => selected.has(o.value))
  const stop = ((!radio || manual) && enabled.find(o => o.value === tab)) || firstSelected || enabled[0]
  function choose(key: string) {
    if (props.multiple) {
      const next = new Set(options.filter(o => selected.has(o.value)).map(o => o.value))
      if (!next.delete(key)) next.add(key)
      const keys = [...next]
      if (props.value === undefined) setDraft(keys)
      props.onValueChange?.(keys)
    } else if (selected.has(key)) {
      if (props.required) return
      if (props.value === undefined) setDraft(null)
      props.onValueChange?.(null)
    } else {
      if (props.value === undefined) setDraft(key)
      props.onValueChange?.(key)
    }
  }
  return <div ref={root} role={radio ? 'radiogroup' : 'group'} aria-label={label} aria-disabled={disabled}
    onBlur={manual ? e => { if (!e.currentTarget.contains(e.relatedTarget)) setTab(undefined) } : undefined}
    aria-required={radio || undefined} aria-orientation={radio ? orientation : undefined}
    className={classes('eu-toggle-group', className)} data-orientation={orientation}
    data-has-selection={!props.multiple && index >= 0 || undefined}
    style={{ '--eu-segment-index': index, '--eu-segment-count': options.length } as CSSProperties}>
    {options.map(option => {
      const active = selected.has(option.value)
      return <button key={option.value} type="button" className="eu-toggle" disabled={disabled || option.disabled}
        tabIndex={stop === option ? 0 : -1} aria-label={option.accessibleLabel}
        {...(radio ? {role:'radio','aria-checked':active} : {'aria-pressed':active})}
        onFocus={() => { if (!radio || manual) setTab(option.value) }} onClick={() => choose(option.value)}
        onKeyDown={e => {
          if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
          const vertical = orientation === 'vertical'
          const reverse = e.currentTarget.closest('[dir]')?.getAttribute('dir') ?? (rtl ? 'rtl' : 'ltr')
          const step = vertical ? (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0)
            : (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) * (reverse === 'rtl' ? -1 : 1)
          if (!step && e.key !== 'Home' && e.key !== 'End') return
          e.preventDefault()
          const buttons = e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(':scope > button:enabled')
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1
            : (enabled.indexOf(option) + step + enabled.length) % enabled.length
          buttons[next]?.focus()
          if (radio && !manual && enabled[next]) choose(enabled[next].value)
        }}>{option.icon}{option.label}</button>
    })}
    {name && !disabled && enabled.filter(o => selected.has(o.value)).map(o =>
      <input type="hidden" key={o.value} name={name} value={o.value} />)}
  </div>
}
