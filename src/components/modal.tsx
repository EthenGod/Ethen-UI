'use client'

import { Modal as HeroModal } from '@heroui/react/modal'
import type { ComponentProps } from 'react'
import { useHeroOverlay, withScrollLock } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'

function ModalBackdrop({ ref, children, ...props }: ComponentProps<typeof HeroModal.Backdrop>) {
  const { instance, binding } = useHeroOverlay(ref, props)
  if (!usePortalReady(props.UNSTABLE_portalContainer)) return <></>
  return <HeroModal.Backdrop key={instance} {...props} {...binding}>{withScrollLock(children)}</HeroModal.Backdrop>
}

function ModalRoot(props: ComponentProps<typeof HeroModal.Root>) {
  return <HeroModal.Root {...props} />
}

export const Modal: typeof HeroModal = /* @__PURE__ */ (() => {
  const Root = Object.assign(ModalRoot, { displayName: HeroModal.displayName })
  const Backdrop = Object.assign(ModalBackdrop, { displayName: HeroModal.Backdrop.displayName })
  return Object.assign(Root, HeroModal, { Root, Backdrop })
})()
export type Modal = import('@heroui/react/modal').Modal
