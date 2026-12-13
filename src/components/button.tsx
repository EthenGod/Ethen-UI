'use client'

import { Button as HeroButton, type ButtonProps } from '@heroui/react/button'
import { useButtonActions } from '../lib/button-actions.js'

function ButtonRoot(props: ButtonProps) {
  const actions = useButtonActions(props, props.isPending)
  return <HeroButton {...actions} />
}

export const Button: typeof HeroButton = /* @__PURE__ */ (() => {
  const Root = Object.assign(ButtonRoot, { displayName: HeroButton.displayName })
  return Object.assign(Root, HeroButton, { Root })
})()
export type Button = import('@heroui/react/button').Button
