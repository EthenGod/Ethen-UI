import { useEffectEvent } from '@react-aria/utils'
import type { ButtonProps } from 'react-aria-components/Button'

type Actions = Pick<ButtonProps, 'onPress' | 'onPressUp' | 'onClick'>

// The keyboard listener survives from keydown to keyup. React Aria reads
// the current press handlers but keeps the synthetic click from keydown.
// Let the release clean up focus and pressed state, even when busy.
export function useButtonActions<T extends Actions>(props: T, pending: boolean | undefined) {
  const click = useEffectEvent(pending ? undefined : props.onClick)
  if (pending) return { ...props, onPress: undefined, onPressUp: undefined, onClick: undefined }
  return props.onClick ? { ...props, onClick: click } : props
}
