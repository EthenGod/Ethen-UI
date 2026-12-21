'use client'

import { memo, useId, type ReactNode } from 'react'
import { ScrollArea } from '../components/scroll-area.js'
import { Button, Drawer } from '../components/index.js'
import { useThemeContainer } from '../theme.js'
import { useDialogEntryEscape } from '../lib/overlay-input.js'
import { cn } from '../lib/cn.js'

export interface DetailDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

// The caller can clear its selection as soon as it closes the drawer. Keep the
// last committed content on the moving surface until HeroUI releases it.
const DetailPanel = memo(function DetailPanel({ title, description, children, footer, className }: Omit<DetailDrawerProps, 'onOpenChange'>) {
  const descriptionId = useId()
  return (
    <Drawer.Dialog className={cn('eu-detail-dialog', className)} aria-describedby={description ? descriptionId : undefined}>
      <Drawer.Header className="eu-dialog-header">
        <Drawer.Heading>{title}</Drawer.Heading>
        <Drawer.CloseTrigger aria-label="关闭详情" />
        {description && <p id={descriptionId} className="eu-detail-description">{description}</p>}
      </Drawer.Header>
      <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<Drawer.Body className="eu-detail-body" />}>{children}</ScrollArea>
      <Drawer.Footer>{footer ?? <Button slot="close" variant="secondary">关闭</Button>}</Drawer.Footer>
    </Drawer.Dialog>
  )
}, (_previous, next) => !next.open)

/** Controlled HeroUI drawer. Its portal stays inside the nearest Ethen UI theme. */
export function DetailDrawer({ open, onOpenChange, ...panel }: DetailDrawerProps) {
  const container = useThemeContainer()
  // Keep the dialog's own ref available to HeroUI's drag handler.
  const entryRef = useDialogEntryEscape(() => onOpenChange(false))
  return (
    <Drawer.Backdrop ref={entryRef} isOpen={open} onOpenChange={onOpenChange} UNSTABLE_portalContainer={container ?? undefined} className="eu-detail-backdrop">
      <Drawer.Content placement="right">
        <DetailPanel {...panel} open={open} />
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}
