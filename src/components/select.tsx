'use client'

import { Select as HeroSelect, type SelectProps } from '@heroui/react/select'
import { getScrollParent } from '@react-aria/utils'
import { Fragment, useContext, useEffect, useLayoutEffect, useReducer, useRef, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { PopoverContext } from 'react-aria-components/Popover'
import { SelectStateContext } from 'react-aria-components/Select'
import { useSlottedContext } from 'react-aria-components/slots'
import { OverlayScrollLock, useOverlayInput } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'

type BoundList = {
  open: boolean
  trigger: RefObject<Element | null>
  list: RefObject<Element | null>
  children: ReactNode
}

// React Aria positions the list while its popup is still scaling. Correct
// only the amount clipped in the local scrollport, in unscaled CSS pixels.
function revealOption(list: Element | null) {
  const row = list?.ownerDocument.activeElement
  if (!(row instanceof HTMLElement) || row.getAttribute('role') !== 'option' || !list?.contains(row)) return
  const view = getScrollParent(row, true)
  if (!(view instanceof HTMLElement) || !list.closest('.select__popover')?.contains(view)) return
  const port = view.getBoundingClientRect()
  const item = row.getBoundingClientRect()
  if (!port.height || item.height > port.height) return
  const delta = Math.min(0, item.top - port.top) || Math.max(0, item.bottom - port.bottom)
  if (delta) view.scrollBy({ top: delta * view.offsetHeight / port.height, behavior: 'instant' })
}

// HeroUI keeps the popup mounted while it fades. Restore the trigger before
// another press can reach an old row. A reversal needs a fresh collection for
// React Aria to apply its opening focus strategy, but the same popup surface.
function SelectContent({ open, trigger, list, children }: BoundList) {
  const previous = useRef(open)
  const origin = useRef<HTMLElement | null>(null)
  const [entry, reopen] = useReducer(n => n + 1, 0)
  // An initially open or programmatically opened select need not have
  // started from the trigger. Capture focus before the list takes it.
  useLayoutEffect(() => {
    if (!open) return
    const active = trigger.current?.ownerDocument.activeElement
    if (active instanceof HTMLElement && active !== active.ownerDocument.body && !list.current?.contains(active)) {
      origin.current = active
    }
  }, [open, trigger, list])
  useEffect(() => {
    if (previous.current === open) return
    previous.current = open
    const button = trigger.current
    const box = list.current
    if (!(button instanceof HTMLElement) || !box?.isConnected) return
    const active = box.ownerDocument.activeElement
    if (!open) {
      const target = origin.current?.isConnected ? origin.current : button
      if (box.contains(active)) target.focus({ preventScroll: true })
      origin.current = null
    } else if (active === button || active === box.ownerDocument.body) {
      reopen()
    }
  }, [open, trigger, list])

  useEffect(() => {
    const box = list.current
    const surface = box?.closest('.select__popover')
    if (!open || !box || !surface) return
    // Placement and the collection's scroll restore use the first frame.
    // A quick Home/End can change focus while the surface is still scaling.
    let frame: number
    const cancel = () => cancelAnimationFrame(frame)
    const schedule = () => {
      cancel()
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => revealOption(box))
      })
    }
    schedule()
    box.addEventListener('keydown', schedule, true)
    surface.addEventListener('wheel', cancel, { passive: true, capture: true })
    surface.addEventListener('pointerdown', cancel, true)
    return () => {
      cancel()
      box.removeEventListener('keydown', schedule, true)
      surface.removeEventListener('wheel', cancel, true)
      surface.removeEventListener('pointerdown', cancel, true)
    }
  }, [open, list, entry])

  return <Fragment key={entry}>{children}</Fragment>
}

function SelectPopover({ ref, children, ...props }: ComponentProps<typeof HeroSelect.Popover>) {
  const binding = useSlottedContext(PopoverContext, props.slot)
  const merged = useOverlayInput(ref)
  const state = useContext(SelectStateContext)
  const ready = usePortalReady(props.UNSTABLE_portalContainer)
  // The hidden collection must still be built, including on the server.
  if (state?.isOpen && !ready) return <></>
  return <HeroSelect.Popover {...props} ref={merged}>
    {state && binding?.scrollRef && !(props.isNonModal ?? binding.isNonModal) && <OverlayScrollLock />}
    {state && binding?.triggerRef && binding.scrollRef
      ? <SelectContent open={state.isOpen} trigger={binding.triggerRef} list={binding.scrollRef}>{children}</SelectContent>
      : children}
  </HeroSelect.Popover>
}

function SelectRoot<T extends object = object, M extends 'single' | 'multiple' = 'single'>(props: SelectProps<T, M>) {
  return <HeroSelect.Root {...props} />
}

export const Select: typeof HeroSelect = /* @__PURE__ */ (() => {
  const Root = Object.assign(SelectRoot, { displayName: HeroSelect.displayName })
  const Popover = Object.assign(SelectPopover, { displayName: HeroSelect.Popover.displayName })
  return Object.assign(Root, HeroSelect, { Root, Popover })
})()
export type Select<T extends object = object> = import('@heroui/react/select').Select<T>
