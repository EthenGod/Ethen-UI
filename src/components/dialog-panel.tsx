'use client'

import { Modal } from '@heroui/react/modal'
import { ScrollArea } from './scroll-area.js'
import { Drawer } from './drawer.js'
import { useId, type ReactNode } from 'react'
import { cn } from '../lib/cn.js'

export interface DialogPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  variant?: 'dialog' | 'sheet'
  closeLabel?: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}

/** A named HeroUI modal or right drawer. Each primitive owns its portal, focus and exit. */
export function DialogPanel({ open, onOpenChange, title, description, variant = 'dialog',
  closeLabel = '关闭', children, actions, className }: DialogPanelProps) {
  const descriptionId = useId()
  const surface = { className: cn('eu-dialog-panel', className), 'aria-describedby': description ? descriptionId : undefined }
  const note = description && <p className="eu-dialog-panel__description" id={descriptionId}>{description}</p>
  if (variant === 'sheet') return <Drawer.Backdrop isOpen={open} onOpenChange={onOpenChange}>
    <Drawer.Content placement="right"><Drawer.Dialog {...surface}>
      <Drawer.Header className="eu-dialog-header">
        <Drawer.Heading>{title}</Drawer.Heading>
        <Drawer.CloseTrigger aria-label={closeLabel} />
        {note}
      </Drawer.Header>
      <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<Drawer.Body />}>{children}</ScrollArea>
      {actions && <Drawer.Footer>{actions}</Drawer.Footer>}
    </Drawer.Dialog></Drawer.Content>
  </Drawer.Backdrop>
  return <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
    <Modal.Container><Modal.Dialog {...surface}>
      <Modal.Header className="eu-dialog-header">
        <Modal.Heading>{title}</Modal.Heading>
        <Modal.CloseTrigger aria-label={closeLabel} />
        {note}
      </Modal.Header>
      <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<Modal.Body />}>{children}</ScrollArea>
      {actions && <Modal.Footer>{actions}</Modal.Footer>}
    </Modal.Dialog></Modal.Container>
  </Modal.Backdrop>
}
