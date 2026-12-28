'use client'

/*! Historical field grouping adapted from shadcn/ui, MIT.
 * Revision 0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4. See docs/licenses/shadcn-MIT.txt. */
import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { cn } from '../lib/cn.js'

export interface FieldGroupProps extends ComponentPropsWithRef<'fieldset'> {
  legend: ReactNode
  description?: ReactNode
  error?: ReactNode
  orientation?: 'horizontal' | 'vertical'
}

/** Native disabled, form association and the legend remain on the fieldset.
 * Link group-level guidance without replacing the consumer's description. */
export function FieldGroup({ legend, children, className, description, error, orientation = 'vertical',
  'aria-describedby': describedBy, 'aria-invalid': invalid, ...attrs }: FieldGroupProps) {
  const prefix = useId()
  const hint = description != null && description !== false ? prefix + '-description' : undefined
  const issue = error != null && error !== false ? prefix + '-error' : undefined
  return <fieldset {...attrs} data-slot="field-set" className={cn('eu-field-set',className)}
    aria-describedby={cn(describedBy,hint,issue) || undefined} aria-invalid={invalid ?? (issue ? true : undefined)}>
    <legend data-slot="field-legend">{legend}</legend>
    {hint && <div id={hint} className="eu-group-description">{description}</div>}
    <div data-slot="field-group" data-orientation={orientation} className="eu-field-group">{children}</div>
    {issue && <div id={issue} role="alert" className="eu-group-error">{error}</div>}
  </fieldset>
}
