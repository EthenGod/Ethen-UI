'use client'

import { Drawer as HeroDrawer, type DrawerDialogProps, type DrawerProps } from '@heroui/react/drawer'
import { useLayoutEffect, useRef, type ComponentProps, type PointerEvent as ReactPointerEvent, type PointerEventHandler } from 'react'
import { useHeroOverlay, withScrollLock } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'

interface Drag {
  element: HTMLElement
  pointerId: number
  pointerType: string
  restingTransform: string
  cancel: PointerEventHandler<HTMLElement>
}

function DrawerSurface({ attributes, render }: { attributes: ComponentProps<'section'>; render: DrawerDialogProps['render'] }) {
  const drag = useRef<Drag | null>(null)
  const pressedPointer = useRef<number | null>(null)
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

  // Before the drag threshold HeroUI hasn't taken capture. A release outside
  // the panel can therefore be missed. End that press before forwarding a
  // hover or another press, while preserving normal pointer-move callbacks.
  function cancelMissedRelease(event: ReactPointerEvent<HTMLElement>) {
    if (pressedPointer.current !== event.pointerId) return
    pressedPointer.current = null
    event.currentTarget.dispatchEvent(new PointerEvent('pointercancel', {
      pointerId: event.pointerId, pointerType: event.pointerType, bubbles: true,
    }))
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (draggable && event.button === 0) {
      cancelMissedRelease(event)
      pressedPointer.current = event.pointerId
    }
    attributes.onPointerDown?.(event)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (event.buttons === 0) cancelMissedRelease(event)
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
    if (pressedPointer.current === event.pointerId) pressedPointer.current = null
    attributes.onPointerUp?.(event)
    restore(event)
  }

  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    if (pressedPointer.current === event.pointerId) pressedPointer.current = null
    const cancel = attributes.onPointerCancel ?? drag.current?.cancel
    cancel?.(event)
    restore(event)
  }

  function onLostPointerCapture(event: ReactPointerEvent<HTMLElement>) {
    attributes.onLostPointerCapture?.(event)
    if (event.target === event.currentTarget) {
      if (pressedPointer.current === event.pointerId) pressedPointer.current = null
      restore(event)
    }
  }

  const props = { ...attributes, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture }
  return render ? render(props, undefined) : <section {...props} />
}

function DrawerDialog({ render, ...props }: DrawerDialogProps) {
  return <HeroDrawer.Dialog {...props} render={attributes => <DrawerSurface attributes={attributes} render={render} />} />
}

function DrawerBackdrop({ ref, children, ...props }: ComponentProps<typeof HeroDrawer.Backdrop>) {
  const { instance, binding } = useHeroOverlay(ref, props)
  if (!usePortalReady(props.UNSTABLE_portalContainer)) return <></>
  return <HeroDrawer.Backdrop key={instance} {...props} {...binding}>{withScrollLock(children)}</HeroDrawer.Backdrop>
}

function DrawerRoot(props: DrawerProps) { return <HeroDrawer.Root {...props} /> }

export const Drawer: typeof HeroDrawer = /* @__PURE__ */ (() => {
  const Dialog = Object.assign(DrawerDialog, { displayName: HeroDrawer.Dialog.displayName })
  const Root = Object.assign(DrawerRoot, { displayName: HeroDrawer.displayName })
  const Backdrop = Object.assign(DrawerBackdrop, { displayName: HeroDrawer.Backdrop.displayName })
  return Object.assign(Root, HeroDrawer, { Root, Backdrop, Dialog })
})()
export type Drawer = import('@heroui/react').Drawer
