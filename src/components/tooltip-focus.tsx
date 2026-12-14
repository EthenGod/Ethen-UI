import { useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { TooltipContext, TooltipTriggerStateContext } from 'react-aria-components/Tooltip'

// Focusing a clipped trigger can scroll several ancestors after the tooltip
// has opened. Only guard that scroll dispatch, never the next user input.
export function TooltipFocus({ children }: { children: ReactNode }) {
  const state = useContext(TooltipTriggerStateContext)
  const binding = useContext(TooltipContext)
  const target = binding && 'triggerRef' in binding ? binding.triggerRef : null
  const reveal = useRef<Event | null>(null)
  const [align, setAlign] = useState(false)
  useLayoutEffect(() => {
    if (align) setAlign(false)
  }, [align])
  useLayoutEffect(() => {
    const trigger = target?.current
    const win = trigger?.ownerDocument.defaultView
    if (!state?.isOpen || !trigger || !win || !trigger.matches(':focus-visible')) return
    const onScroll = (event: Event) => { reveal.current = event }
    const stop = () => {
      reveal.current = null
      win.removeEventListener('scroll', onScroll, true)
      win.removeEventListener('wheel', stop, true)
      win.removeEventListener('pointerdown', stop, true)
      win.removeEventListener('keydown', stop, true)
      win.cancelAnimationFrame(frame)
    }
    win.addEventListener('scroll', onScroll, true)
    win.addEventListener('wheel', stop, { capture: true, passive: true })
    win.addEventListener('pointerdown', stop, true)
    win.addEventListener('keydown', stop, true)
    let frame = win.requestAnimationFrame(() => { frame = win.requestAnimationFrame(stop) })
    return stop
  }, [state?.isOpen, target])

  const value = useMemo(() => state && {
    ...state,
    close(immediate?: boolean) {
      if (immediate && reveal.current?.eventPhase && target?.current?.matches(':focus-visible')) {
        setAlign(true)
        return
      }
      state.close(immediate)
    },
  }, [state, target])
  // A scroll can move the anchor after the last resize notification.
  // Reconnect just the positioner before paint. Keep both the description
  // and any stateful content mounted, with the user's placement options.
  const anchor = align && binding && 'triggerRef' in binding
    ? { ...binding, triggerRef: { current: null } } : binding
  return <TooltipTriggerStateContext value={value}>
    <TooltipContext value={anchor}>{children}</TooltipContext>
  </TooltipTriggerStateContext>
}
