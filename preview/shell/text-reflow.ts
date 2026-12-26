import { createTextReflow } from '../../src/lib/text-reflow.js'

export function observeTextReflow(root: HTMLElement, blocked: () => boolean, single = false) {
  const motion = createTextReflow(root)
  if (!motion) return
  const { reset, stop } = motion
  const contrast = matchMedia('(forced-colors: active)')
  const observer = new ResizeObserver(entries => {
    if (blocked() || contrast.matches) return reset()
    const changes = entries.map(entry => motion.read(entry.target as HTMLElement))
    for (const apply of changes) apply?.()
  })
  if (single) observer.observe(root)
  else for (const node of root.querySelectorAll('.eu-reading-spread .eu-reflow-text, .eu-proof-figure .eu-reflow-text')) observer.observe(node)
  return { reset, stop, dispose() { observer.disconnect(); reset() } }
}
