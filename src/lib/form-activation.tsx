import type { ButtonProps } from 'react-aria-components/Button'

type Key = {
  down: KeyboardEvent
  pressed?: boolean
  bubble?: boolean
  cancel?: boolean
  stop?: boolean
}

// Native submit/reset buttons activate on Space release. React Aria has
// already completed that press at document capture, before the browser
// dispatches the trusted click that performs the actual form action.
const spaces = /* @__PURE__ */ new WeakMap<EventTarget, Key>()
type Press = NonNullable<ButtonProps['onPress']>

function observe(handler?: Press, activation = false): Press | undefined {
  if (!handler && !activation) return
  return event => {
    const key = event.pointerType === 'keyboard' && event.key === ' ' && spaces.get(event.target)
    if (!key) return handler?.(event)
    if (activation) {
      const button = event.target
      key.pressed = true
      // A cancelled default action never clicks. Drop its marker after
      // this native action, even if the host stops keyup in capture.
      setTimeout(() => { if (spaces.get(button) === key) spaces.delete(button) }, 0)
    }
    handler?.({
      ...event,
      continuePropagation() {
        key.bubble = true
        event.continuePropagation()
      },
    })
  }
}

type ButtonActions = Pick<ButtonProps, 'onClick' | 'onPress' | 'onPressStart' | 'onPressEnd' | 'onPressUp'>

export function formActions(
  { onPress, onPressStart, onPressEnd, onPressUp }: ButtonActions,
  render: ButtonProps['render'],
  click: NonNullable<ButtonProps['onClick']>,
): ButtonActions & Pick<ButtonProps, 'render'> {
  return {
    onPressStart: observe(onPressStart),
    onPressEnd: observe(onPressEnd),
    onPressUp: observe(onPressUp),
    onPress: observe(onPress, true),
    onClick(event) {
      const key = spaces.get(event.currentTarget || event.target)
      click(event)
      if (key?.pressed) {
        key.cancel = event.isDefaultPrevented()
        key.stop = event.isPropagationStopped()
      }
    },
    render(dom, state) {
      const props: typeof dom = {
        ...dom,
        onKeyDown(event) {
          if (!event.repeat) {
            const button = event.currentTarget
            if (event.key === ' ' && event.isTrusted && (button.type === 'reset' || button.type === 'submit')) {
              spaces.set(button, { down: event.nativeEvent })
            } else if (event.key === ' ' || event.key === 'Enter') spaces.delete(button)
          }
          dom.onKeyDown?.(event)
        },
        onClick(event) {
          const button = event.currentTarget
          const key = spaces.get(button)
          if (key?.pressed && !key.down.defaultPrevented &&
              event.isTrusted && event.detail === 0 && event.target === button) {
            spaces.delete(button)
            if (!key.bubble || key.stop) event.stopPropagation()
            if (key.cancel) event.preventDefault()
            return
          }
          dom.onClick?.(event)
        },
      }
      return render ? render(props, state) : <button {...props} />
    },
  }
}
