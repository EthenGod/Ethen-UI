'use client'

import { Modal as HeroModal } from '@heroui/react/modal'
import type { ComponentProps } from 'react'
import { usePortalReady } from '../lib/portal-host.js'

function ModalBackdrop(props: ComponentProps<typeof HeroModal.Backdrop>) {
  if (!usePortalReady(props.UNSTABLE_portalContainer)) return <></>
  return <HeroModal.Backdrop {...props} />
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
