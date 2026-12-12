import type { TooltipProps } from 'react-aria-components/Tooltip'

type Position = { placement: TooltipProps['placement']; offset: number }
const gutter = 12
// Leave room for a short line of text and its padding.
const minLabelSpace = 64

function neighbors(first: DOMRect, second: DOMRect) {
  const gapX = Math.max(0, first.left - second.right, second.left - first.right)
  const gapY = Math.max(0, first.top - second.bottom, second.top - first.bottom)
  return Math.hypot(gapX, gapY) <= 24
}

// Measure the current buttons together, before the shared label changes. The
// tooltip itself is hoverable and must not swallow a press on the next button.
export function measureGroup(anchor: Element | null, triggers: ReadonlySet<Element>, { placement = 'top', offset }: Position) {
  const adjacent = new Set<Element>()
  const result = (side = placement, extra = 0) => ({ adjacent, position: { placement: side, offset: offset + extra } })
  if (!anchor?.isConnected) return result()

  const box = anchor.getBoundingClientRect()
  let row = false
  let column = false
  let top = box.top
  let bottom = box.bottom
  for (const trigger of triggers) {
    if (trigger === anchor) continue
    const other = trigger.getBoundingClientRect()
    if (!other.width || !other.height) continue
    top = Math.min(top, other.top)
    bottom = Math.max(bottom, other.bottom)
    if (!neighbors(box, other)) continue
    adjacent.add(trigger)
    row ||= other.top < box.bottom && other.bottom > box.top
    column ||= other.left < box.right && other.right > box.left
  }

  const viewport = anchor.ownerDocument.documentElement
  const vertical = /^(top|bottom)/.test(placement)
  const side = Math.max(box.left, viewport.clientWidth - box.right) - offset - gutter
  if (!column) return !vertical && (row || side < minLabelSpace) ? result('top') : result()
  if (!row && side >= minLabelSpace) {
    if (!vertical) return result()
    return result(getComputedStyle(anchor).direction === 'rtl' ? 'left' : 'right')
  }

  // Choose the shorter route around a grid or a full-width stack.
  const before = box.top - top
  const after = bottom - box.bottom
  const below = viewport.clientHeight - bottom
  const above = top >= minLabelSpace && below >= minLabelSpace ? before <= after : top >= below
  return above ? result('top', before) : result('bottom', after)
}

// Let the side label wrap to fit. Keep the gutter on the side chosen by
// React Aria after flipping, without adding space between label and button.
export const bubbleSize: TooltipProps['style'] = ({ placement }) => {
  if (placement === 'left') return { marginLeft: gutter }
  if (placement === 'right') return { marginRight: gutter }
  return { width: 'max-content' }
}
