'use client'

import { ScrollShadow } from '@heroui/react/scroll-shadow'
import { Tabs as HeroTabs, type TabsProps } from '@heroui/react/tabs'
import { mergeRefs } from '@react-aria/utils'
import { Children, cloneElement, isValidElement, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'
import { useTheme } from '../theme.js'

// Scroll only the strip, never the dialog or page around it. A focused tab can
// differ from the selected one in manual keyboard activation mode.
function reveal(view: HTMLElement, list: HTMLElement, selected = false) {
  const tab = list.querySelector<HTMLElement>(':scope > [role="tab"]:focus') ??
    list.querySelector<HTMLElement>(':scope > [role="tab"][aria-selected="true"]')
  if (!tab) return
  const vertical = view.dataset.orientation === 'vertical'
  const axis = vertical ? 'top' : 'left'
  const length = vertical ? 'height' : 'width'
  const size = vertical ? view.clientHeight : view.clientWidth
  const bounds = view.getBoundingClientRect()
  if (!size || !bounds[length]) return
  const target = tab.getBoundingClientRect()
  // Rectangles include CSS zoom / scaling. Scroll distances and padding don't.
  const unit = size / bounds[length]
  const start = (target[axis] - bounds[axis]) * unit
  const end = start + target[length] * unit
  const style = getComputedStyle(view)
  const padding = parseFloat(vertical ? style.scrollPaddingTop : style.scrollPaddingLeft) || 0
  const inset = Math.min(padding, (size - (end - start)) / 2)
  const delta = Math.min(0, start - inset) + Math.max(0, end - size + inset)
  if (Math.abs(delta) > 0.5) view.scrollBy({ [axis]: delta, behavior: 'instant' })

  // React Aria stages the old position as a translation for one frame.
  // After a jump across screens, start near the destination on the same
  // side. Leave visible origins, live reversals and the original easing alone.
  if (!selected || view.closest('[data-reduce-motion="true"]')) return
  const marker = tab.querySelector<HTMLElement>('[data-slot="tabs-indicator"]')
  if (!marker?.style.translate || marker.style.translate === 'none') return
  const source = marker.getBoundingClientRect()
  const center = source[axis] + source[length] / 2 - bounds[axis]
  if (center >= 0 && center <= bounds[length]) return
  const distance = Math.min(24, target[length] * unit / 4) * (center < 0 ? -1 : 1)
  marker.style.translate = vertical ? `0 ${distance}px` : `${distance}px 0`
  for (const animation of marker.getAnimations()) {
    if ('transitionProperty' in animation && animation.transitionProperty === 'translate') animation.cancel()
  }
}

function observeStrip(view: HTMLDivElement | null) {
  const list = view?.querySelector<HTMLElement>(':scope > [role="tablist"]')
  if (!view || !list) return
  // Leave wheel, touch and arrow scrolling alone. Only follow selection,
  // reordering, direction and layout changes, and only while overflowing.
  const change = new MutationObserver(records => {
    if (records.some(record => record.type === 'attributes' || record.target === list)) {
      reveal(view, list, records.some(record => record.attributeName === 'aria-selected'))
    }
  })
  let watching = false
  const resize = new ResizeObserver(() => {
    const overflow = view.dataset.orientation === 'vertical'
      ? view.scrollHeight > view.clientHeight
      : view.scrollWidth > view.clientWidth
    if (overflow && !watching) {
      change.observe(list, { childList: true, subtree: true, attributeFilter: ['aria-selected', 'data-orientation'] })
      for (let node: Element | null = view; node; node = node.parentElement) {
        change.observe(node, { attributeFilter: ['dir'] })
      }
    } else if (!overflow && watching) change.disconnect()
    watching = overflow
    if (overflow) reveal(view, list)
  })
  // In Firefox a zoom change can move the scroll offset without changing
  // the CSS box. Use physical pixels on the stationary viewport only.
  const pixels = typeof ResizeObserverEntry !== 'undefined' && 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype
  resize.observe(view, pixels ? { box: 'device-pixel-content-box' } : undefined)
  resize.observe(list)
  return () => { resize.disconnect(); change.disconnect() }
}

function TabScroller({ ref, ...props }: ComponentProps<typeof ScrollShadow>) {
  const merged = useMemo(() => mergeRefs(ref, observeStrip), [ref])
  // The roving tab itself is the keyboard stop, including in Firefox.
  return <ScrollShadow {...props} ref={merged} tabIndex={-1} />
}

function arrowStep(button: HTMLButtonElement) {
  const view = button.parentElement?.querySelector<HTMLElement>(':scope > .tabs__list-container__scroller')
  if (!view) return
  const vertical = view.dataset.orientation === 'vertical'
  const rtl = !vertical && getComputedStyle(view).direction === 'rtl'
  const next = button.classList.contains('tabs__list-container__scroll-next')
  const step = (vertical ? view.clientHeight : view.clientWidth) * (next !== rtl ? 0.8 : -0.8)
  const axis = vertical ? 'top' : 'left'
  const offset = () => vertical ? view.scrollTop : view.scrollLeft
  const move = (to: number) => view.scrollTo({ [axis]: to, behavior: 'instant' })
  const target = offset() + step
  return {
    finish: () => move(target),
    cancel() {
      // A request for the same offset can be ignored during a native smooth
      // scroll. Change it and restore it synchronously, before the next paint.
      const here = offset()
      move(here + Math.sign(step))
      move(here)
    },
  }
}

function TabListContainer({ render, ...props }: ComponentProps<typeof HeroTabs.ListContainer<'div'>>) {
  const { reducedMotion } = useTheme()
  const pending = useRef<ReturnType<typeof arrowStep>>(undefined)
  const clear = () => { pending.current = undefined }
  const interrupt = () => { pending.current?.cancel(); clear() }
  useLayoutEffect(() => {
    if (reducedMotion) {
      pending.current?.finish()
      clear()
    }
  }, [reducedMotion])
  return <HeroTabs.ListContainer {...props} render={attributes => {
    const children = Children.map(attributes.children, child => {
      if (isValidElement<ComponentProps<typeof ScrollShadow>>(child) && child.type === ScrollShadow) {
        return <TabScroller {...child.props} onScrollEnd={clear} onWheelCapture={interrupt}
          onKeyDownCapture={interrupt} onPointerDownCapture={interrupt} />
      }
      // HeroUI requests smooth scrolling explicitly. Keep that click intact
      // unless reduced motion is requested before or during the scroll.
      if (isValidElement<ComponentProps<'button'>>(child) && child.type === 'button' &&
        child.props.className?.includes('tabs__list-container__scroll-')) {
        return cloneElement(child, { onClick: event => {
          const step = arrowStep(event.currentTarget)
          if (reducedMotion && step) return step.finish()
          pending.current = step
          child.props.onClick?.(event)
        } })
      }
      return child
    })
    const content = { ...attributes, children }
    return render ? render(content, undefined) : <div {...content} />
  }} />
}

function TabsRoot(props: TabsProps) { return <HeroTabs.Root {...props} /> }

export const Tabs: typeof HeroTabs = /* @__PURE__ */ (() => {
  const Root = Object.assign(TabsRoot, { displayName: HeroTabs.displayName })
  const ListContainer = Object.assign(TabListContainer, { displayName: HeroTabs.ListContainer.displayName })
  return Object.assign(Root, HeroTabs, { Root, ListContainer })
})()
export type Tabs = import('@heroui/react/tabs').Tabs
