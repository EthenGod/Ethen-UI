'use client'

import { Popover as HeroPopover } from '@heroui/react/popover'
import type { ComponentProps } from 'react'
import { PopoverContext } from 'react-aria-components/Popover'
import { useSlottedContext } from 'react-aria-components/slots'
import { OverlayScrollLock, useHeroOverlay } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'

function PopoverContent({ ref, children, ...props }: ComponentProps<typeof HeroPopover.Content>) {
  const context = useSlottedContext(PopoverContext, props.slot)
  const { instance, binding } = useHeroOverlay(ref, props)
  if (!usePortalReady(props.UNSTABLE_portalContainer)) return <></>
  return <HeroPopover.Content key={instance} {...props} {...binding}>
    {!(props.isNonModal ?? context?.isNonModal) && <OverlayScrollLock />}
    {children}
  </HeroPopover.Content>
}

function PopoverRoot(props: ComponentProps<typeof HeroPopover.Root>) {
  return <HeroPopover.Root {...props} />
}

export const Popover: typeof HeroPopover = /* @__PURE__ */ (() => {
  const Root = Object.assign(PopoverRoot, { displayName: HeroPopover.displayName })
  const Content = Object.assign(PopoverContent, { displayName: HeroPopover.Content.displayName })
  return Object.assign(Root, HeroPopover, { Root, Content })
})()
export type Popover = import('@heroui/react/popover').Popover
