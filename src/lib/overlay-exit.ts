// A cancelled CSS transition rejects the group of finished promises
// React Aria awaits. Let any replacement finish before releasing the
// same closing surface. Nested controls have independent animations.
export async function finishInterruptedExit(node: HTMLElement, current: () => boolean, release: () => void) {
  const running = () => node.getAnimations().filter(animation => animation.playState === 'running')
  const result = await Promise.allSettled(running().map(animation => animation.finished))
  if (!result.some(animation => animation.status === 'rejected')) return
  while (current() && node.isConnected && node.hasAttribute('data-exiting')) {
    const active = running()
    if (!active.length) return release()
    await Promise.allSettled(active.map(animation => animation.finished))
  }
}
