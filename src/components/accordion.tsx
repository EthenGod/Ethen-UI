'use client'

import { Accordion as HeroAccordion } from '@heroui/react/accordion'
import { mergeRefs } from '@react-aria/utils'
import { useContext, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'
import { DisclosureStateContext } from 'react-aria-components/Disclosure'
import { useTheme } from '../theme.js'

function AccordionPanel({ ref, ...props }: ComponentProps<typeof HeroAccordion.Panel>) {
  const { isExpanded } = useContext(DisclosureStateContext)!
  const { reducedMotion } = useTheme()
  const panel = useRef<HTMLDivElement>(null)
  const wasExpanded = useRef(isExpanded)
  const merged = useMemo(() => mergeRefs(ref, panel), [ref])

  useLayoutEffect(() => {
    const el = panel.current
    if (!el || isExpanded === wasExpanded.current) return
    wasExpanded.current = isExpanded
    if (!isExpanded && el.matches(':focus-within')) {
      const item = el.closest('[data-slot="accordion-item"]')
      item?.querySelector<HTMLElement>('[data-slot="accordion-trigger"]')?.focus({ preventScroll: true })
    }

    // The closing panel is already aria-hidden. Exclude it from keyboard
    // navigation until hidden="until-found" takes over and search can find it.
    let blocked = !isExpanded && !el.inert
    if (blocked) el.inert = true
    const release = () => {
      if (blocked) el.inert = false
      blocked = false
    }
    let active = true
    // Disclosure measures and starts its transition in the parent's layout
    // effect. Hiding an ancestor cancels it, skipping React Aria's completion.
    // Restore the same final state unless a newer toggle has taken ownership.
    queueMicrotask(async () => {
      if (!active) return
      await Promise.allSettled((el.getAnimations?.() ?? []).map(a => a.finished))
      if (!active) return
      if (isExpanded && el.style.getPropertyValue('--disclosure-panel-height') !== 'auto') {
        el.style.setProperty('--disclosure-panel-width', 'auto')
        el.style.setProperty('--disclosure-panel-height', 'auto')
      } else if (!isExpanded && !el.hasAttribute('hidden')) {
        el.setAttribute('hidden', 'until-found')
      }
      release()
    })
    return () => {
      active = false
      release()
    }
  }, [isExpanded])

  useLayoutEffect(() => {
    const el = panel.current
    if (!reducedMotion || !el || el.hasAttribute('hidden')) return
    // Preserve the upstream completion that restores auto height or
    // hidden="until-found". Cancelling rejects the animation's promise.
    for (const animation of el.getAnimations?.() ?? []) {
      if ('transitionProperty' in animation && animation.transitionProperty === 'height') animation.finish()
    }
  }, [reducedMotion])

  return <HeroAccordion.Panel {...props} ref={merged} />
}

function AccordionRoot(props: ComponentProps<typeof HeroAccordion.Root>) {
  return <HeroAccordion.Root {...props} />
}

export const Accordion: typeof HeroAccordion = /* @__PURE__ */ (() => {
  const Root = Object.assign(AccordionRoot, { displayName: HeroAccordion.displayName })
  const Panel = Object.assign(AccordionPanel, { displayName: HeroAccordion.Panel.displayName })
  return Object.assign(Root, HeroAccordion, { Root, Panel })
})()
export type Accordion = import('@heroui/react/accordion').Accordion
