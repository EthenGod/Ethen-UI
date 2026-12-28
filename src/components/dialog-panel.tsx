'use client'

import { useId, type ReactNode } from 'react'
import { keepDialogFocus, useDialogEntryEscape } from '../lib/overlay-input.js'
import { cn } from '../lib/cn.js'
import { Drawer } from './drawer.js'
import { Modal } from './modal.js'
import { ScrollArea } from './scroll-area.js'

export interface DialogPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  variant?: 'dialog' | 'sheet'
  /** Alert dialogs ignore outside presses by default. Put autoFocus on the safe action. */
  role?: 'dialog' | 'alertdialog'
  isDismissable?: boolean
  closeLabel?: string
  children?: ReactNode
  actions?: ReactNode
  className?: string
}

/** A named HeroUI modal or right drawer. Each primitive owns its portal, focus and exit. */
export function DialogPanel({ open, onOpenChange, title, description, variant = 'dialog',
  role = 'dialog', isDismissable = role !== 'alertdialog', closeLabel = '关闭', children, actions, className }: DialogPanelProps) {
  const descriptionId = useId()
  const onMouseDown = isDismissable ? undefined : keepDialogFocus
  const ref = useDialogEntryEscape(() => onOpenChange(false))
  const surface = { ref, role, className: cn('eu-dialog-panel', className), 'aria-describedby': description ? descriptionId : undefined }
  const note = description && <p className="eu-dialog-panel__description" id={descriptionId}>{description}</p>
  if (variant === 'sheet') return <Drawer.Backdrop isOpen={open} onOpenChange={onOpenChange} isDismissable={isDismissable} onMouseDown={onMouseDown}>
    <Drawer.Content placement="right"><Drawer.Dialog {...surface}>
      <Drawer.Header className="eu-dialog-header">
        <Drawer.Heading>{title}</Drawer.Heading>
        <Drawer.CloseTrigger aria-label={closeLabel} />
        {note}
      </Drawer.Header>
      {children != null && <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<Drawer.Body />}>{children}</ScrollArea>}
      {actions && <Drawer.Footer>{actions}</Drawer.Footer>}
    </Drawer.Dialog></Drawer.Content>
  </Drawer.Backdrop>
  return <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange} isDismissable={isDismissable} onMouseDown={onMouseDown}>
    <Modal.Container><Modal.Dialog {...surface}>
      <Modal.Header className="eu-dialog-header">
        <Modal.Heading>{title}</Modal.Heading>
        <Modal.CloseTrigger aria-label={closeLabel} />
        {note}
      </Modal.Header>
      {children != null && <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<Modal.Body />}>{children}</ScrollArea>}
      {actions && <Modal.Footer>{actions}</Modal.Footer>}
    </Modal.Dialog></Modal.Container>
  </Modal.Backdrop>
}
