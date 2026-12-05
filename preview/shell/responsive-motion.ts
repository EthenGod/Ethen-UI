import { useLayoutEffect } from 'react'

type Group = { breaks: number[]; targets: string }
const gallery: Group[] = [
  { breaks: [720], targets: '.eu-suite-header-inner > .eu-suite-libraries' },
  { breaks: [700], targets: '.eu-reading-spread > .eu-reading-proof' },
  { breaks: [600, 1100], targets: '.eu-suite-grid > [data-component]' },
]
const album: Group[] = [
  { breaks: [720], targets: '.eu-proof-header-surface > nav, .eu-proof-spread > .eu-proof-figure' },
]
const dragged = '[data-dk-glass-contact], [data-dk-glass-dragging], .is-scrubbing'
const visible = (r: DOMRect, w: number, h: number) =>
  r.right > 0 && r.left < w && r.bottom > 0 && r.top < h

/** Follow CSS layout across its actual discrete lane changes. No scroll or layout observer. */
export function useResponsiveMotion(root: HTMLElement | null, route: 'gallery' | 'album',
  reduced: boolean, skin: string | null) {
  useLayoutEffect(() => {
    if (!root || reduced || skin === null || !Element.prototype.animate) return
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const groups = route === 'gallery' ? gallery : album
    let frame = 0, initial = 0, width = innerWidth, height = innerHeight, scroll = scrollY
    let boxes = new Map<HTMLElement, DOMRect>()
    const moves = new Map<HTMLElement, Animation>()
    const all = groups.map(group => group.targets).join(',')
    const translation = (node: HTMLElement): [number, number] => {
      const [x, y] = getComputedStyle(node).translate.split(' ').map(parseFloat)
      return [x || 0, y || 0]
    }
    const cancel = (node: HTMLElement) => {
      moves.get(node)?.cancel()
      moves.delete(node)
    }
    const observe = () => {
      width = innerWidth; height = innerHeight; scroll = scrollY
      boxes = new Map(Array.from(root.querySelectorAll<HTMLElement>(all), node => {
        const rect = node.getBoundingClientRect()
        const [x, y] = moves.has(node) ? translation(node) : [0, 0]
        return [node, new DOMRect(rect.x - x, rect.y - y, rect.width, rect.height)]
      }))
    }
    // Let the first committed layout paint. No animation for initial placement.
    initial = requestAnimationFrame(observe)
    const resize = () => {
      if (frame || innerWidth === width && innerHeight === height) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const changed = groups.filter(group => group.breaks.some(point => (width <= point) !== (innerWidth <= point)))
        const oldWidth = width, oldHeight = height, scrollDelta = scroll - scrollY
        const before = boxes
        const selection = getSelection()
        const range = selection?.isCollapsed === false ? selection.getRangeAt(0) : null
        const pause = media.matches || document.hidden ||
          !!document.querySelector('dialog[open], [role=dialog]:not([aria-hidden=true])')
        const crossed = new Set(changed.flatMap(group => [...root.querySelectorAll<HTMLElement>(group.targets)]))
        const offsets = new Map<HTMLElement, [number, number]>()
        for (const node of crossed) {
          const active = moves.get(node)
          if (active) {
            offsets.set(node, translation(node))
            cancel(node)
          }
        }
        // One layout read batch, then translations. Native sizes and scroll anchoring stay live.
        observe()
        if (pause) return
        for (const node of crossed) {
          const from = before.get(node), to = boxes.get(node)
          if (!from || !to || !visible(new DOMRect(from.x, from.y + scrollDelta, from.width, from.height), oldWidth, oldHeight) || !visible(to, width, height) ||
              node.matches(':active') || node.closest(dragged) || node.querySelector(dragged) ||
              range?.intersectsNode(node) || node.getAnimations().some(animation => animation.playState === 'running')) continue
          let [x, y] = offsets.get(node) ?? [0, 0]
          x += from.x - to.x; y += from.y - to.y + scrollDelta
          const distance = Math.hypot(x, y)
          if (distance < 2) continue
          // Keep long lane changes navigable and clear of adjacent controls.
          const limit = Math.min(1, 56 / distance)
          const horizontal = Math.max(Math.min(0, -to.left), Math.min(x * limit, Math.max(0, width - to.right)))
          const animation = node.animate({ translate: [`${horizontal}px ${y * limit}px`, 'none'] },
            { duration: 190, easing: 'cubic-bezier(.2,.7,.24,1)' })
          animation.id = 'eu-responsive-reflow'
          moves.set(node, animation)
          animation.onfinish = () => { if (moves.get(node) === animation) moves.delete(node) }
        }
      })
    }
    const stop = () => { for (const node of moves.keys()) cancel(node) }
    addEventListener('resize', resize, { passive: true })
    media.addEventListener('change', stop)
    return () => {
      removeEventListener('resize', resize)
      media.removeEventListener('change', stop)
      cancelAnimationFrame(initial)
      cancelAnimationFrame(frame)
      stop()
    }
  }, [root, route, reduced, skin])
}
