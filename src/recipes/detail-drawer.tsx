'use client'

import { useId, type ReactNode } from 'react'
import { Button, Drawer } from '../components/index.js'
import { useThemeContainer } from '../theme.js'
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

/** Controlled HeroUI drawer. Its portal stays inside the nearest Ethen UI theme. */
export function DetailDrawer({ open, onOpenChange, title, description, children, footer, className }: DetailDrawerProps) {
  const container = useThemeContainer()
  const descriptionId = useId()
  return (
    <Drawer.Backdrop isOpen={open} onOpenChange={onOpenChange} UNSTABLE_portalContainer={container ?? undefined} className="eu-detail-backdrop">
      <Drawer.Content placement="right">
        <Drawer.Dialog className={cn('eu-detail-dialog', className)} aria-describedby={description ? descriptionId : undefined}>
          <Drawer.CloseTrigger aria-label="关闭详情" />
          <Drawer.Header>
            <Drawer.Heading>{title}</Drawer.Heading>
            {description && <p id={descriptionId} className="eu-detail-description">{description}</p>}
          </Drawer.Header>
          <Drawer.Body className="eu-detail-body">{children}</Drawer.Body>
          <Drawer.Footer>{footer ?? <Button slot="close" variant="secondary">关闭</Button>}</Drawer.Footer>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  )
}
