'use client'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { classes, useValue } from './state.js'

export interface CollapsibleProps {
  trigger: ReactNode | ((open: boolean) => ReactNode)
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
  className?: string
  label?: string
}
export function Collapsible({trigger, children, open, defaultOpen = false, onOpenChange, disabled, className, label}: CollapsibleProps) {
  const [expanded, toggle] = useValue(open, defaultOpen, onOpenChange)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = panel.current!
    if (!expanded && el.contains(el.ownerDocument.activeElement)) button.current?.focus()
  }, [expanded])
  return <div className={classes('eu-collapsible', className)} data-open={expanded}>
    <button type="button" ref={button} id={id} aria-label={label} disabled={disabled}
      aria-controls={id + '-panel'} aria-expanded={expanded} onClick={() => toggle(!expanded)}>
      {typeof trigger === 'function' ? trigger(expanded) : trigger}
      <span aria-hidden="true" className="eu-disclosure-arrow" />
    </button>
    <div ref={panel} id={id + '-panel'} inert={!expanded} role="region" aria-labelledby={id} aria-hidden={!expanded}
      className="eu-disclosure-body"><div>{children}</div></div>
  </div>
}
