'use client'

import { Drawer as HeroDrawer, type DrawerDialogProps, type DrawerProps } from '@heroui/react'
import { useLayoutEffect, useRef, type ComponentProps, type PointerEvent as ReactPointerEvent, type PointerEventHandler } from 'react'

interface Drag {
  element: HTMLElement
  pointerId: number
  pointerType: string
  restingTransform: string
  cancel: PointerEventHandler<HTMLElement>
}

function DrawerSurface({ attributes, render }: { attributes: ComponentProps<'section'>; render: DrawerDialogProps['render'] }) {
  const drag = useRef<Drag | null>(null)
  const draggable = Boolean(attributes.onPointerMove)

  // HeroUI removes its handlers when isDismissable changes. Cancel the
  // gesture it already owns before a captured pointer can leave a stale offset.
  useLayoutEffect(() => {
    const active = drag.current
    if (!draggable && active?.element.hasPointerCapture(active.pointerId)) {
      active.element.dispatchEvent(new PointerEvent('pointercancel', {
        pointerId: active.pointerId, pointerType: active.pointerType, bubbles: true,
      }))
    }
  }, [draggable])

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const element = event.currentTarget
    const restingTransform = element.style.transform
    attributes.onPointerMove?.(event)
    if (attributes.onPointerCancel && element.hasPointerCapture?.(event.pointerId) && !drag.current) {
      drag.current = { element, pointerId: event.pointerId, pointerType: event.pointerType, restingTransform, cancel: attributes.onPointerCancel }
    }
  }

  function restore(event: ReactPointerEvent<HTMLElement>) {
    const active = drag.current
    if (active?.pointerId !== event.pointerId || active.element !== event.currentTarget) return
    drag.current = null
    // A dismissed drag leaves its last inline transform on the mounted node.
    // Transition it alongside the panel's translate. A close, a vetoed close
    // and a mid-exit reopen all start at the released position.
    active.element.style.transform = active.restingTransform
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    attributes.onPointerUp?.(event)
    restore(event)
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    const cancel = attributes.onPointerCancel ?? drag.current?.cancel
    cancel?.(event)
    restore(event)
  }

  function onLostPointerCapture(event: ReactPointerEvent<HTMLElement>) {
    attributes.onLostPointerCapture?.(event)
    if (event.target === event.currentTarget) restore(event)
  }

  const props = { ...attributes, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture }
  return render ? render(props, undefined) : <section {...props} />
}

function DrawerDialog({ render, ...props }: DrawerDialogProps) {
  return <HeroDrawer.Dialog {...props} render={attributes => <DrawerSurface attributes={attributes} render={render} />} />
}

function DrawerRoot(props: DrawerProps) { return <HeroDrawer.Root {...props} /> }

export const Drawer: typeof HeroDrawer = /* @__PURE__ */ (() => {
  const Dialog = Object.assign(DrawerDialog, { displayName: HeroDrawer.Dialog.displayName })
  const Root = Object.assign(DrawerRoot, { displayName: HeroDrawer.displayName })
  return Object.assign(Root, HeroDrawer, { Root, Dialog })
})()
export type Drawer = import('@heroui/react').Drawer
