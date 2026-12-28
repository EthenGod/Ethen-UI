'use client'

import { Slider as HeroSlider } from '@heroui/react/slider'
import { mergeRefs } from '../lib/react-tools.js'
import { useMemo, type ComponentProps } from 'react'

// React Aria starts "dragging" even for a stationary track tap. Let a tap
// travel, but hand direct movement to the pointer on its first real step.
function followPointer(track: HTMLDivElement | null) {
  const win = track?.ownerDocument.defaultView
  if (!track || !win) return
  let gesture: AbortController | undefined
  const end = () => {
    gesture?.abort()
    gesture = undefined
    track.removeAttribute('data-eu-direct')
  }
  const begin = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return
    end()
    gesture = new win.AbortController()
    const options = { capture: true, signal: gesture.signal }
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId || (next.clientX === event.clientX && next.clientY === event.clientY)) return
      track.setAttribute('data-eu-direct', '')
      win.removeEventListener('pointermove', move, true)
    }
    const release = (next: PointerEvent) => { if (next.pointerId === event.pointerId) end() }
    win.addEventListener('pointermove', move, options)
    win.addEventListener('pointerup', release, options)
    win.addEventListener('pointercancel', release, options)
    win.addEventListener('blur', end, options)
  }
  track.addEventListener('pointerdown', begin, true)
  return () => { end(); track.removeEventListener('pointerdown', begin, true) }
}

function SliderTrack({ ref, ...props }: ComponentProps<typeof HeroSlider.Track>) {
  const merged = useMemo(() => mergeRefs(ref, followPointer), [ref])
  return <HeroSlider.Track {...props} ref={merged} />
}

export const Slider: typeof HeroSlider = /* @__PURE__ */ (() => {
  const Track = Object.assign(SliderTrack, { displayName: HeroSlider.Track.displayName })
  return Object.assign((props: ComponentProps<typeof HeroSlider>) => <HeroSlider {...props} />, HeroSlider, { Track })
})()
export type Slider = import('@heroui/react/slider').Slider
