'use client'

import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, type ReactNode, type Ref, type RefObject } from 'react'
import { PopoverContext } from 'react-aria-components/Popover'
import { useSlottedContext } from 'react-aria-components/slots'
import { OverlayScrollLock, useHeroOverlay } from '../lib/overlay-input.js'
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
  let view = row.parentElement
  while (view && !(/^(auto|scroll|overlay)$/.test(getComputedStyle(view).overflowY) &&
    view.scrollHeight > view.clientHeight)) view = view.parentElement
  if (!(view instanceof HTMLElement) || !list.closest('.select__popover')?.contains(view)) return
  const port = view.getBoundingClientRect()
  const item = row.getBoundingClientRect()
  if (!port.height || item.height > port.height) return
  const delta = Math.min(0, item.top - port.top) || Math.max(0, item.bottom - port.bottom)
  if (delta) view.scrollBy({ top: delta * view.offsetHeight / port.height, behavior: 'instant' })
}

// HeroUI keeps the popup mounted while it fades. Restore the trigger before
// another press can reach an old row. An editable combo box keeps input focus.
// A reversal needs a fresh collection for React Aria to apply its opening
// focus strategy, but the same popup surface.
function CollectionContent({ open, trigger, list, children }: BoundList) {
  const previous = useRef(open)
  const origin = useRef<HTMLElement | null>(null)
  const [entry, reopen] = useReducer(n => n + 1, 0)
  // An initially open or programmatically opened list need not have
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
    } else if (button.contains(active) || active === box.ownerDocument.body) {
      reopen()
    }
  }, [open, trigger, list])

  useEffect(() => {
    const box = list.current
    // Only Select moves DOM focus into the list. ComboBox tracks a virtual
    // option from its input and manages that option's scroll itself.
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

type PopupProps = {
  ref?: Ref<HTMLElement>
  children: ReactNode
  slot?: string | null
  defaultOpen?: boolean
  isExiting?: boolean
  isNonModal?: boolean
  UNSTABLE_portalContainer?: Element | null
}

export function useCollectionPopover(props: PopupProps, open?: boolean) {
  const binding = useSlottedContext(PopoverContext, props.slot)
  const surface = useHeroOverlay(props.ref, props)
  const ready = usePortalReady(props.UNSTABLE_portalContainer)
  // Preserve the hidden collection used to build options, including on the server.
  if (open && !ready) return null
  if (open == null || !binding?.triggerRef || !binding.scrollRef) return { ...surface, children: props.children }
  return {
    ...surface,
    children: <>
      {!(props.isNonModal ?? binding.isNonModal) && <OverlayScrollLock />}
      <CollectionContent open={open} trigger={binding.triggerRef} list={binding.scrollRef}>
        {props.children}
      </CollectionContent>
    </>,
  }
}
