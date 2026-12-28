'use client'

import { Accordion as HeroAccordion } from '@heroui/react/accordion'
import { mergeRefs } from '../lib/react-tools.js'
import { useContext, useLayoutEffect, useMemo, useRef, type ComponentProps, type RefObject } from 'react'
import { DisclosureStateContext } from 'react-aria-components/Disclosure'
import { useTheme } from '../theme.js'

function isHeightChange(animation: Animation) {
  return 'transitionProperty' in animation && animation.transitionProperty === 'height'
}

const panelHeight = '--disclosure-panel-height'
const panelWidth = '--disclosure-panel-width'
type PanelTarget = { expanded: boolean; moving: boolean; width: string; height: string }

// Disclosure waits for every animation on the panel. A caller's decoration
// can finish long after the next toggle, hiding an open panel or setting a
// closing panel back to auto. Reconcile in the same turn as that late write,
// before layout or focus can change. Cancelled animations do not write back.
function watchExtraAnimations(
  el: HTMLElement, expanded: boolean, animations: Animation[], latest: RefObject<PanelTarget | null>,
) {
  const target = {
    expanded, moving: true,
    width: el.style.getPropertyValue(panelWidth), height: el.style.getPropertyValue(panelHeight),
  }
  latest.current = target
  void Promise.all(animations.map(a => a.finished)).then(() => {
    const next = latest.current
    if (!next || next === target) return
    if ((next.moving || next.expanded) && el.getAttribute('hidden') === 'until-found') el.removeAttribute('hidden')
    if ((next.moving || !next.expanded) && el.style.getPropertyValue(panelHeight) === 'auto') {
      el.style.setProperty(panelWidth, next.width)
      el.style.setProperty(panelHeight, next.height)
    }
  }, () => {})
  return target
}

function AccordionPanel({ ref, ...props }: ComponentProps<typeof HeroAccordion.Panel>) {
  const { isExpanded } = useContext(DisclosureStateContext)!
  const { reducedMotion } = useTheme()
  const panel = useRef<HTMLDivElement>(null)
  const wasExpanded = useRef(isExpanded)
  const latest = useRef<PanelTarget | null>(null)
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
      const animations = el.getAnimations?.() ?? []
      const changes = animations.filter(isHeightChange)
      const target = changes.length !== animations.length
        ? watchExtraAnimations(el, isExpanded, animations, latest) : null
      await Promise.allSettled(changes.map(a => a.finished))
      if (target) target.moving = false
      if (!active) return
      if (isExpanded && el.style.getPropertyValue(panelHeight) !== 'auto') {
        el.style.setProperty(panelWidth, 'auto')
        el.style.setProperty(panelHeight, 'auto')
      } else if (!isExpanded && !el.hasAttribute('hidden')) {
        el.setAttribute('hidden', 'until-found')
      }
      release()
    })
    return () => {
      active = false
      latest.current = null
      release()
    }
  }, [isExpanded])

  useLayoutEffect(() => {
    const el = panel.current
    if (!reducedMotion || !el || el.hasAttribute('hidden')) return
    // Preserve the upstream completion that restores auto height or
    // hidden="until-found". Cancelling rejects the animation's promise.
    for (const animation of el.getAnimations?.() ?? []) {
      if (isHeightChange(animation)) animation.finish()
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
