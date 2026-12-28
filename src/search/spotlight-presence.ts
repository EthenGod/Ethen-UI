'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

const strength = '--eu-spot-strength'

/** One reversible progress value drives the native backdrop and both painted surfaces. */
export function useSpotlightPresence(dialog: RefObject<HTMLDialogElement | null>, reduced: boolean, onExit: () => void) {
  const motion = useRef<Animation | null>(null)
  const latest = useRef({ reduced, onExit })
  latest.current = { reduced, onExit }

  function cancel() {
    const previous = motion.current
    if (!previous) return
    previous.onfinish = previous.oncancel = null
    previous.cancel()
    motion.current = null
  }
  function settle(box: HTMLDialogElement, opening: boolean) {
    if (opening) box.dataset.presence = 'open'
    else latest.current.onExit()
  }
  function move(opening: boolean, first = false) {
    const box = dialog.current!
    const win = box.ownerDocument.defaultView!
    const style = win.getComputedStyle(box)
    const from = first ? 0 : Number(style.getPropertyValue(strength))
    const to = opening ? 1 : 0
    const time = style.getPropertyValue(opening ? '--eu-spot-enter' : '--eu-spot-exit').trim()
    const milliseconds = parseFloat(time) * (time.endsWith('ms') ? 1 : 1000)
    cancel()
    box.style.setProperty(strength, String(to))
    box.dataset.presence = opening ? 'entering' : 'exiting'
    const duration = milliseconds * Math.abs(to - from)
    if (!duration || latest.current.reduced || !win.CSS?.registerProperty || typeof box.animate !== 'function') {
      settle(box, opening)
      return
    }
    const animation = box.animate([{ [strength]: from }, { [strength]: to }], {
      duration, easing: opening ? 'ease-out' : 'ease-in',
    })
    motion.current = animation
    // A host can cancel all animations (for example during navigation).
    // Complete the native dialog lifecycle unless our own reversal took over.
    animation.onfinish = animation.oncancel = () => {
      if (motion.current !== animation) return
      motion.current = null
      settle(box, opening)
    }
  }
  useLayoutEffect(() => {
    const box = dialog.current
    if (reduced && box?.open && motion.current) {
      cancel()
      settle(box, box.dataset.presence === 'entering')
    }
  }, [dialog, reduced])
  useLayoutEffect(() => cancel, [])
  return { move, cancel }
}
