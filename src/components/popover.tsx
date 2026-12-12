'use client'

import { Popover as HeroPopover } from '@heroui/react/popover'
import type { ComponentProps } from 'react'
import { usePortalReady } from '../lib/portal-host.js'

function PopoverContent(props: ComponentProps<typeof HeroPopover.Content>) {
  if (!usePortalReady(props.UNSTABLE_portalContainer)) return <></>
  return <HeroPopover.Content {...props} />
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
