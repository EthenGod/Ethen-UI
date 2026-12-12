import { useCallback, useLayoutEffect, useRef, type ContextType } from 'react'
import type { TooltipProps, TooltipTriggerStateContext } from 'react-aria-components/Tooltip'

export type TriggerState = NonNullable<ContextType<typeof TooltipTriggerStateContext>>

// A direct move from the keyboard can enter a button before React Aria sees
// the mouse move. Retry its own warmup on that move, never on layout alone.
function bind(trigger: Element, state: TriggerState, replaced: boolean, group?: Set<Element>) {
  const doc = trigger.ownerDocument
  // A focusable aria-disabled action can explain why it is unavailable.
  const unavailable = () => trigger.matches(':disabled, [data-pending]:not(:focus)')
  let waiting = false
  const leaveReplacement = () => state.close()
  const move = (event: Event) => {
    const pointer = event as PointerEvent
    if (pointer.pointerType !== 'mouse' || pointer.buttons || unavailable()) return
    // Some engines leave the old hover attached to the removed element.
    // Match this first real move on its replacement with the usual close delay.
    if (replaced) {
      replaced = false
      trigger.addEventListener('pointerleave', leaveReplacement, { once: true })
    }
    state.open()
  }
  const stop = () => {
    if (!waiting) return
    waiting = false
    trigger.removeEventListener('pointermove', move)
    trigger.removeEventListener('pointerdown', stop)
    trigger.removeEventListener('pointerleave', stop)
    doc.removeEventListener('keydown', key, true)
  }
  const dismiss = () => {
    stop()
    state.close(true)
  }
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape') dismiss()
  }
  const enter = (event: Event) => {
    const pointer = event as PointerEvent
    if (pointer.pointerType !== 'mouse') return
    if (pointer.buttons || unavailable()) return dismiss()
    // WebKit may enter the replacement under a stationary pointer.
    if (replaced && !trigger.matches(':focus')) state.close(true)
    if (state.isOpen || waiting) return
    waiting = true
    trigger.addEventListener('pointermove', move, { once: true })
    trigger.addEventListener('pointerdown', stop)
    trigger.addEventListener('pointerleave', stop)
    doc.addEventListener('keydown', key, true)
  }
  group?.add(trigger)
  trigger.addEventListener('pointerenter', enter)
  return {
    trigger,
    update(next: TriggerState) {
      state = next
      if (replaced && trigger.matches(':focus')) replaced = false
      if ((waiting || state.isOpen) && unavailable()) dismiss()
      else if (state.isOpen) stop()
    },
    dispose() {
      // A detached button may never get pointerleave. Don't let a stale
      // timer make the first hint on an unrelated button open instantly.
      if (waiting) dismiss()
      group?.delete(trigger)
      trigger.removeEventListener('pointerenter', enter)
      trigger.removeEventListener('pointerleave', leaveReplacement)
    },
  }
}

export function useTooltipTarget(ref: TooltipProps['triggerRef'], state: TriggerState | null, group?: Set<Element>) {
  const binding = useRef<ReturnType<typeof bind> | null>(null)
  const clear = useCallback(() => {
    binding.current?.dispose()
    binding.current = null
  }, [])
  useLayoutEffect(() => clear, [clear, group])

  // Keep connected buttons registered across sibling updates. On a reverse
  // trip React may open this item before it restores the next button's ref.
  useLayoutEffect(() => {
    const trigger = ref?.current
    const replaced = !!binding.current && binding.current.trigger !== trigger
    if (replaced) {
      clear()
      if (state?.isOpen) state.close(true)
    }
    if (!trigger || !state) return
    binding.current ??= bind(trigger, state, replaced, group)
    binding.current.update(state)
  })
}
