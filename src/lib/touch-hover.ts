import { useEffect } from 'react'

// On a hybrid device the mouse may remain parked on a control across a
// touchscreen tap. Neither :hover nor a library's hover state has to clear.
// Ignore only hover paint until the next real mouse/pen interaction.
export function useTouchHoverGuard(root: HTMLElement | null) {
  useEffect(() => {
    if (!root) return
    const update = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (event.type !== 'pointerdown') return
        root.setAttribute('data-eu-touch', '')
        root.addEventListener('pointermove', update, true)
      } else if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        root.removeAttribute('data-eu-touch')
        root.removeEventListener('pointermove', update, true)
      }
    }
    root.addEventListener('pointerdown', update, true)
    return () => {
      root.removeEventListener('pointerdown', update, true)
      root.removeEventListener('pointermove', update, true)
      root.removeAttribute('data-eu-touch')
    }
  }, [root])
}
