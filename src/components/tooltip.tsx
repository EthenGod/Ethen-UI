'use client'

import type { ComponentProps } from 'react'
import { Tooltip as HeroTooltip } from '@heroui/react/tooltip'
import { TooltipFocus } from './tooltip-focus.js'

function TooltipRoot(props: ComponentProps<typeof HeroTooltip.Root>) {
  return <HeroTooltip.Root {...props} />
}

function TooltipContent(props: ComponentProps<typeof HeroTooltip.Content>) {
  return <TooltipFocus><HeroTooltip.Content {...props} /></TooltipFocus>
}

export const Tooltip: typeof HeroTooltip = /* @__PURE__ */ (() => {
  const Root = Object.assign(TooltipRoot, { displayName: HeroTooltip.displayName })
  const Content = Object.assign(TooltipContent, { displayName: HeroTooltip.Content.displayName })
  return Object.assign(Root, HeroTooltip, { Root, Content })
})()
export type Tooltip = import('@heroui/react/tooltip').Tooltip
