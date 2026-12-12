'use client'

import { Select as HeroSelect, type SelectProps } from '@heroui/react/select'
import { useContext, type ComponentProps } from 'react'
import { SelectStateContext } from 'react-aria-components/Select'
import { usePortalReady } from '../lib/portal-host.js'

function SelectPopover(props: ComponentProps<typeof HeroSelect.Popover>) {
  const state = useContext(SelectStateContext)
  const ready = usePortalReady(props.UNSTABLE_portalContainer)
  // The hidden collection must still be built, including on the server.
  if (state?.isOpen && !ready) return <></>
  return <HeroSelect.Popover {...props} />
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
