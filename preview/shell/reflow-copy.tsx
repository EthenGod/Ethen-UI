import { observeTextReflow } from './text-reflow.js'

// Panels and portals mount after the initial gallery scan. Observe their own
// copy for the lifetime of the mounted node, including during dialog resize.
function attach(node: HTMLSpanElement | null) {
  if (!node) return
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const blocked = () => media.matches || document.hidden || getSelection()?.isCollapsed === false ||
    !!node.closest('[data-reduce-motion="true"], [data-eu-glass-reduced="true"], [inert], [aria-hidden="true"]')
  const motion = observeTextReflow(node, blocked, true)
  if (!motion) return
  media.addEventListener('change', motion.reset)
  node.addEventListener('pointerdown', motion.stop)
  return () => {
    media.removeEventListener('change', motion.reset)
    node.removeEventListener('pointerdown', motion.stop)
    motion.dispose()
  }
}

export function ReflowCopy({ children }: { children: string }) {
  return <span className="eu-reflow-host"><span className="eu-reflow-text" ref={attach}>{children}</span></span>
}
