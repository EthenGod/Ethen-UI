'use client'

import { ScrollShadow } from '@heroui/react/scroll-shadow'
import { Tabs as HeroTabs, type TabsProps } from '@heroui/react/tabs'
import { useIsSSR } from '@react-aria/ssr'
import { mergeRefs } from '@react-aria/utils'
import { Children, cloneElement, isValidElement, useLayoutEffect, useMemo, useRef, type ComponentProps } from 'react'
import { useTheme } from '../theme.js'

function stopTranslation(marker: Element | null) {
  for (const animation of marker?.getAnimations?.() ?? []) {
    if ('transitionProperty' in animation && animation.transitionProperty === 'translate') animation.cancel()
  }
}

// Scroll only the strip, never the dialog or page around it. A focused tab can
// differ from the selected one in manual keyboard activation mode.
function reveal(view: HTMLElement, list: HTMLElement, bounds: DOMRect, selected: boolean) {
  const tab = list.querySelector<HTMLElement>(':scope > [role="tab"]:focus') ??
    list.querySelector<HTMLElement>(':scope > [role="tab"][aria-selected="true"]')
  if (!tab) return
  const vertical = view.dataset.orientation === 'vertical'
  const axis = vertical ? 'top' : 'left'
  const length = vertical ? 'height' : 'width'
  const size = vertical ? view.clientHeight : view.clientWidth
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
  if (Math.abs(delta) > 0.5) {
    const offset = vertical ? view.scrollTop : view.scrollLeft
    const direction = !vertical && style.direction === 'rtl' ? -1 : 1
    if (offset || direction * delta > 0) view.scrollBy({ [axis]: delta, behavior: 'instant' })
  }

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
  stopTranslation(marker)
}

function observeStrip(view: HTMLDivElement | null) {
  const list = view?.querySelector<HTMLElement>(':scope > [role="tablist"]')
  if (!view || !list) return
  let aligned = 0, length = 0
  const update = (records: MutationRecord[] = []) => {
    // A pending keypress can still be moving the indicator along the old
    // axis. Keep the length transition, but start it on the new edge.
    if (records.some(record => record.target === list && record.attributeName === 'data-orientation')) {
      stopTranslation(list.querySelector('[data-slot="tabs-indicator"]'))
    }
    const vertical = view.dataset.orientation === 'vertical'
    const limit = vertical ? view.scrollHeight - view.clientHeight : view.scrollWidth - view.clientWidth
    if (limit <= 0) { aligned = length = 0; return }
    const bounds = view.getBoundingClientRect()
    const size = vertical ? bounds.height : bounds.width
    const axis = vertical ? 'scrollTop' : 'scrollLeft'
    // A badge or title may refresh while the user is browsing other tabs.
    // Zoom changes the rendered size, and a shrinking list may clamp the
    // old offset to its new limit. Neither is a user scroll.
    const moved = Math.abs(Math.abs(view[axis]) - Math.min(aligned, limit)) > 1
    if (size === length && moved &&
      !records.some(record => record.type === 'attributes')) return
    length = size
    reveal(view, list, bounds, records.some(record => record.attributeName === 'aria-selected'))
    aligned = Math.abs(view[axis])
  }
  // A longer title can move the current tab without resizing the viewport.
  const change = new MutationObserver(update)
  change.observe(list, {
    childList: true, characterData: true, subtree: true,
    attributeFilter: ['aria-selected', 'data-orientation'],
  })
  for (let node: Element | null = view; node; node = node.parentElement) {
    change.observe(node, { attributeFilter: ['dir'] })
  }
  const win = view.ownerDocument.defaultView ?? window
  const measure = () => update()
  if (!win.ResizeObserver) {
    measure()
    win.addEventListener('resize', measure)
    return () => { win.removeEventListener('resize', measure); change.disconnect() }
  }
  const resize = new win.ResizeObserver(measure)
  // In Firefox a zoom change can move the scroll offset without changing
  // the CSS box. Use physical pixels on the stationary viewport only.
  const pixels = typeof ResizeObserverEntry !== 'undefined' && 'devicePixelContentBoxSize' in ResizeObserverEntry.prototype
  resize.observe(view, pixels ? { box: 'device-pixel-content-box' } : undefined)
  resize.observe(list)
  return () => { resize.disconnect(); change.disconnect() }
}

function TabScroller({ ref, ...props }: ComponentProps<typeof ScrollShadow>) {
  const merged = useMemo(() => mergeRefs(ref, observeStrip), [ref])
  // Automatic shadows require ResizeObserver. Keep native scroll controls
  // available when the host cannot measure the strip.
  const server = useIsSSR()
  const native = !server && typeof ResizeObserver !== 'function'
  // The tab itself is the keyboard stop. Ignore the 1px rounding remainder
  // that can otherwise show a back arrow over the first RTL label at Home.
  return <ScrollShadow {...props} ref={merged} tabIndex={-1} offset={1}
    isEnabled={server || native ? false : props.isEnabled} hideScrollBar={native ? false : props.hideScrollBar} />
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

function TabsRoot(props: TabsProps) {
  const staticSelection = !useIsSSR() && typeof Element.prototype.getAnimations !== 'function'
  return <HeroTabs.Root {...props} data-eu-static-selection={staticSelection || undefined} />
}

export const Tabs: typeof HeroTabs = /* @__PURE__ */ (() => {
  const Root = Object.assign(TabsRoot, { displayName: HeroTabs.displayName })
  const ListContainer = Object.assign(TabListContainer, { displayName: HeroTabs.ListContainer.displayName })
  return Object.assign(Root, HeroTabs, { Root, ListContainer })
})()
export type Tabs = import('@heroui/react/tabs').Tabs
