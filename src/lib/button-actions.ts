import { useEffectEvent } from '@react-aria/utils'
import type { ButtonProps } from 'react-aria-components/Button'

type Actions = Pick<ButtonProps, 'type' | 'onPress' | 'onPressUp' | 'onClick'>

// The keyboard listener survives from keydown to keyup. React Aria reads
// the current press handlers but keeps the synthetic click from keydown.
// Let the release clean up focus and pressed state, even when busy.
export function useButtonActions<T extends Actions>(props: T, pending: boolean | undefined) {
  const click = useEffectEvent(pending ? undefined : props.onClick)
  if (pending) {
    // Pending buttons stay focusable. React Aria guards submit, but
    // a native reset would still discard edits via Space or Enter.
    const inactive = { ...props, onPress: undefined, onPressUp: undefined, onClick: undefined }
    if (props.type === 'reset') inactive.type = 'button'
    return inactive
  }
  return props.onClick ? { ...props, onClick: click } : props
}
