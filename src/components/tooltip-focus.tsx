import { useContext, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode, type Ref } from 'react'
import { mergeRefs } from '../lib/react-tools.js'
import { finishInterruptedExit } from '../lib/overlay-exit.js'
import { TooltipContext, TooltipTriggerStateContext } from 'react-aria-components/Tooltip'

// Keep the trigger, warmup timers and description binding intact if a
// replaced CSS transition strands the old tooltip in its closing state.
export function useTooltipExit<T extends HTMLElement>(ref?: Ref<T>, isOpen?: boolean) {
  const state = useContext(TooltipTriggerStateContext)
  const open = isOpen ?? state?.isOpen
  const surface = useRef<T>(null)
  const [instance, recover] = useReducer(n => n + 1, 0)
  const merged = useMemo(() => mergeRefs(ref, surface), [ref])
  useLayoutEffect(() => {
    const node = surface.current
    if (open || !node?.hasAttribute('data-exiting')) return
    let current = true
    void finishInterruptedExit(node, () => current && surface.current === node, recover)
    return () => { current = false }
  }, [open])
  return { instance, ref: merged }
}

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
