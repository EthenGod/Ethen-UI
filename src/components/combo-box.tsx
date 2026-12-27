'use client'

import { ComboBox as HeroComboBox, type ComboBoxProps } from '@heroui/react/combo-box'
import { useContext, type ComponentProps } from 'react'
import { ComboBoxStateContext } from 'react-aria-components/ComboBox'
import { useCollectionPopover } from './collection-popover.js'

function ComboBoxPopover(props: ComponentProps<typeof HeroComboBox.Popover>) {
  const state = useContext(ComboBoxStateContext)
  const popup = useCollectionPopover(props, state?.isOpen)
  return popup ? <HeroComboBox.Popover key={popup.instance} {...props} {...popup.binding}>{popup.children}</HeroComboBox.Popover> : <></>
}

function ComboBoxRoot<T extends object = object, M extends 'single' | 'multiple' = 'single'>(props: ComboBoxProps<T, M>) {
  return <HeroComboBox.Root {...props} />
}

export const ComboBox: typeof HeroComboBox = /* @__PURE__ */ (() => {
  const Root = Object.assign(ComboBoxRoot, { displayName: HeroComboBox.displayName })
  const Popover = Object.assign(ComboBoxPopover, { displayName: HeroComboBox.Popover.displayName })
  return Object.assign(Root, HeroComboBox, { Root, Popover })
})()
export type ComboBox<T extends object = object, M extends 'single' | 'multiple' = 'single'> =
  import('@heroui/react/combo-box').ComboBox<T, M>
