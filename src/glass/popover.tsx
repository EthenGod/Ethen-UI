'use client'

import type { ReactElement } from 'react'
import { Dialog, DialogTrigger, type DialogProps } from 'react-aria-components/Dialog'
import type { PopoverProps } from 'react-aria-components/Popover'
import { CollectionPopup } from '../collections/popup.js'

export interface GlassPopoverProps {
  /** Pass one GlassButton, including its visible label or aria-label. */
  trigger: ReactElement
  label: string
  children: DialogProps['children']
  placement?: PopoverProps['placement']
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** Applied to the dialog content inside the material surface. */
  className?: string
}

/** Anchor free-form interactive content to a button, inside its own theme. */
export function GlassPopover({ trigger, label, children, placement = 'bottom start', open,
  defaultOpen, onOpenChange, className }: GlassPopoverProps) {
  return <DialogTrigger isOpen={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
    {trigger}
    {/* DialogTrigger also labels the outer Popover. Only the nested Dialog has a role. */}
    <CollectionPopup placement={placement} render={props => <div {...props} aria-labelledby={undefined} />}>
      <Dialog aria-label={label} className={['eu-glass-popover', className].filter(Boolean).join(' ')}>
        {children}
      </Dialog>
    </CollectionPopup>
  </DialogTrigger>
}
