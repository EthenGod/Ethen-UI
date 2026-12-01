'use client'

/*! FieldSet, FieldLegend and FieldGroup adapted from shadcn/ui, MIT.
 * Revision 0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4. See docs/licenses/shadcn-MIT.txt. */
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { cn } from '../lib/cn.js'

export interface FieldGroupProps extends ComponentPropsWithoutRef<'fieldset'> {
  legend: ReactNode
}

/** Visibly groups related controls and names the group for assistive technology. */
export function FieldGroup({ legend, children, className, ...props }: FieldGroupProps) {
  return <fieldset {...props} data-slot="field-set" className={cn('eu-field-set', className)}>
    <legend data-slot="field-legend">{legend}</legend>
    <div data-slot="field-group" className="eu-field-group">{children}</div>
  </fieldset>
}
