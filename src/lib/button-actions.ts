import { useContext, useLayoutEffect, type ContextType } from 'react'
import { useEvent } from './react-tools.js'
import { ButtonContext, type ButtonProps } from 'react-aria-components/Button'
import { DEFAULT_SLOT, useSlottedContext } from 'react-aria-components/slots'
import { releaseDetachedTransitions } from './detached-transitions.js'
import { formActions } from './form-activation.js'

type Actions = Pick<ButtonProps, 'type' | 'slot' | 'render' | 'isPending' |
  'onPress' | 'onPressEnd' | 'onPressStart' | 'onPressUp' | 'onClick'>

// A slot can supply the same actions as the button. Resolve them once, in
// React Aria's order, leaving refs, labels and other slots on the provider.
function chain<T>(first?: (event: T) => void, next?: (event: T) => void) {
  if (!first) return next
  if (!next) return first
  return (event: T) => { first(event); next(event) }
}
function useSlotActions(props: Actions) {
  const value = useContext(ButtonContext)
  const slot = useSlottedContext(ButtonContext, props.slot)
  if (!slot || !(slot.onClick || slot.onPress || slot.onPressUp || slot.onPressStart || slot.onPressEnd)) {
    return { value, slot, actions: props }
  }
  const { onClick, onPress, onPressUp, onPressStart, onPressEnd, ...rest } = slot
  const actions = {
    ...props, onClick: chain(onClick, props.onClick), onPress: chain(onPress, props.onPress),
    onPressUp: chain(onPressUp, props.onPressUp), onPressStart: chain(onPressStart, props.onPressStart),
    onPressEnd: chain(onPressEnd, props.onPressEnd),
  }
  const context = value && 'slots' in value && value.slots
    ? { ...value, slots: { ...value.slots, [props.slot || DEFAULT_SLOT]: rest } } : rest
  return { value: context, slot, actions }
}

// The keyboard listener survives from keydown to keyup. React Aria reads
// the current press handlers but keeps the synthetic click from keydown.
// Let the release clean up focus and pressed state, even when busy.
export function useButtonActions(props: Actions): { value: ContextType<typeof ButtonContext>; actions: Actions } {
  useLayoutEffect(() => releaseDetachedTransitions, [])
  const { value, slot, actions } = useSlotActions(props)
  const type = props.type ?? slot?.type
  const busy = props.isPending ?? slot?.isPending
  const render = props.render ?? slot?.render
  const click = useEvent(busy ? undefined : actions.onClick)
  if (busy) {
    // DialogTrigger supplies its own press handler after slot resolution.
    // React Aria's mergeProps keeps it for undefined and clears it for null.
    // Restrict that sentinel to the internal pending button. Native disabled
    // would blur the trigger and prevent the first retry from the keyboard.
    const inactive = { ...actions, render, isPending: true, onPress: null!, onPressUp: undefined, onClick: undefined }
    // Pending submit buttons already switch type in React Aria.
    if (type === 'reset') inactive.type = 'button'
    return { value, actions: inactive }
  }
  // Normal buttons suppress the native Space click in React Aria.
  // Keep a stable click for handlers added before release. Only native
  // form buttons and custom renderers need the second-click guard.
  if (!render && (type == null || type === 'button')) {
    return { value, actions: { ...actions, onClick: click } }
  }
  const handlers = formActions(actions, render, click)
  return { value, actions: { ...actions, ...handlers } }
}
