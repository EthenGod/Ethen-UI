'use client'
// Adapted from shadcn/ui (MIT), copyright (c) 2023 shadcn.
// Upstream: 0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4, apps/v4/registry/bases/aria/ui/resizable.tsx.
// Ethen UI: semantic CSS classes, explicit handle label, local cn import.
import * as ResizablePrimitive from 'react-resizable-panels'
import { cn } from '../lib/cn.js'

export function ResizablePanelGroup({ className, ...props }: ResizablePrimitive.GroupProps) {
  return <ResizablePrimitive.Group data-slot="resizable-panel-group" className={cn('eu-resizable-group', className)} {...props} />
}
export function ResizablePanel(props: ResizablePrimitive.PanelProps) {
  return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} />
}
export type ResizableHandleProps = ResizablePrimitive.SeparatorProps & { withHandle?: boolean }
export function ResizableHandle({ withHandle = true, className, ...props }: ResizableHandleProps) {
  return <ResizablePrimitive.Separator aria-label="调整面板大小" data-slot="resizable-handle" className={cn('eu-resizable-handle', className)} {...props}>
    {withHandle && <span className="eu-resizable-grip" aria-hidden="true" />}
  </ResizablePrimitive.Separator>
}
