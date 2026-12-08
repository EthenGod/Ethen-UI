'use client'

import { Component, createContext, createRef, useCallback, useContext, useLayoutEffect, useMemo, useState, type ContextType, type ReactNode, type RefObject } from 'react'
import { Tooltip, TooltipContext, TooltipTrigger, TooltipTriggerStateContext, type TooltipProps } from 'react-aria-components/Tooltip'
import { useSlottedContext } from 'react-aria-components/slots'
import { useTheme } from '../theme.js'

type TriggerState = NonNullable<ContextType<typeof TooltipTriggerStateContext>>
type Item = {
  binding: TooltipProps
  triggerRef: RefObject<Element | null>
  state: TriggerState
  label: string
  placement: TooltipProps['placement']
  className: string
  offset: number
}
type Active = Item & { session: number }
type GroupActions = { show: (item: Item) => void; hide: (ref: Item['triggerRef']) => void }
const GroupContext = createContext<GroupActions | null>(null)

function neighbors(a: Element | null, b: Element | null) {
  if (!a?.isConnected || !b?.isConnected) return false
  const first = a.getBoundingClientRect()
  const second = b.getBoundingClientRect()
  const gapX = Math.max(0, first.left - second.right, second.left - first.right)
  const gapY = Math.max(0, first.top - second.bottom, second.top - first.bottom)
  return Math.hypot(gapX, gapY) <= 24
}

// Take the painted box before React replaces the label and React Aria positions
// it at the new anchor. An interrupted trip therefore starts at its current frame.
type MovingProps = { item: Active; reduced: boolean; clear: (ref: Item['triggerRef']) => void }

class MovingTooltip extends Component<MovingProps> {
  private bubble = createRef<HTMLDivElement>()
  private label = createRef<HTMLSpanElement>()
  private movement?: Animation
  private lettering?: Animation

  getSnapshotBeforeUpdate(previous: Readonly<MovingProps>) {
    const node = this.bubble.current
    if (!node || this.props.item.triggerRef === previous.item.triggerRef || !this.props.item.state.isOpen) return null
    if (this.props.reduced || !node.animate || node.ownerDocument.hidden
      || node.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) return null
    return node.getBoundingClientRect()
  }

  componentDidUpdate(previous: Readonly<MovingProps>, _state: unknown, before?: DOMRect | null) {
    if (this.props.reduced && !previous.reduced) {
      this.movement?.cancel()
      this.lettering?.cancel()
      return
    }
    const node = this.bubble.current
    if (!node || !before) return
    this.movement?.cancel()
    this.lettering?.cancel()
    const after = node.getBoundingClientRect()
    if (!after.width || !after.height || !before.width || !before.height) return
    const sx = before.width / after.width
    const sy = before.height / after.height
    const options = { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }
    this.movement = node.animate([
      { translate: `${before.left - after.left}px ${before.top - after.top}px`, scale: `${sx} ${sy}`, transformOrigin: '0 0' },
      { translate: '0px 0px', scale: '1 1', transformOrigin: '0 0' },
    ], options)
    // Keep the glyphs at their reading size inside the changing lens, including
    // a short one-line hint switching to a long, wrapped one at a viewport edge.
    const textFrames = [0, .125, .25, .5, .75, 1].map(offset => ({
      offset,
      scale: `${1 / (sx + (1 - sx) * offset)} ${1 / (sy + (1 - sy) * offset)}`,
      transformOrigin: 'center',
      opacity: .35 + .65 * offset,
    }))
    this.lettering = this.label.current?.animate(textFrames, options)
  }

  componentWillUnmount() {
    this.movement?.cancel()
    this.lettering?.cancel()
  }

  private rememberBubble = (node: HTMLDivElement | null) => {
    this.bubble.current = node
    if (!node && !this.props.item.state.isOpen) this.props.clear(this.props.item.triggerRef)
  }

  render() {
    const { state, binding, className, placement, offset, label } = this.props.item
    return <TooltipTriggerStateContext.Provider value={state}>
      <TooltipContext.Provider value={binding}>
        <Tooltip ref={this.rememberBubble} className={className} placement={placement} offset={offset}
          style={{ width: 'max-content' }}>
          <span style={{ display: 'block', overflow: 'hidden' }}>
            <span ref={this.label} style={{ display: 'block' }}>{label}</span>
          </span>
        </Tooltip>
      </TooltipContext.Provider>
    </TooltipTriggerStateContext.Provider>
  }
}

export function SharedTooltipGroup({ children, reduced }: { children: ReactNode; reduced: boolean }) {
  const [active, setActive] = useState<Active | null>(null)
  const actions = useMemo<GroupActions>(() => ({
    show(item) {
      setActive(last => {
        const same = last?.triggerRef === item.triggerRef
        const nearby = last && !same && neighbors(last.triggerRef.current, item.triggerRef.current)
        return { ...item, state: { ...item.state, shouldSkipAnimation: !!nearby },
          session: (last?.session ?? 0) + (last && !same && !nearby ? 1 : 0) }
      })
    },
    hide(ref) {
      setActive(last => last?.triggerRef === ref && last.state.isOpen
        ? { ...last, state: { ...last.state, isOpen: false, shouldSkipAnimation: false } } : last)
    },
  }), [])
  const clear = useCallback((ref: Item['triggerRef']) => {
    setActive(last => last?.triggerRef === ref && !last.state.isOpen ? null : last)
  }, [])
  return <GroupContext.Provider value={actions}>
    {children}
    {active && <MovingTooltip key={active.session} item={active} reduced={reduced} clear={clear} />}
  </GroupContext.Provider>
}

type ContentProps = Pick<Item, 'label' | 'placement' | 'className' | 'offset'>
export function GroupTooltipContent({ label, placement, className, offset }: ContentProps) {
  const group = useContext(GroupContext)
  const state = useContext(TooltipTriggerStateContext)
  const binding = useSlottedContext(TooltipContext)
  const triggerRef = binding?.triggerRef
  const open = state?.isOpen
  // The React Aria trigger owns timers, dismissal, focus and aria-describedby.
  // Only an open trigger hands its public context to the shared portal.
  useLayoutEffect(() => {
    if (!group || !open || !state || !binding || !triggerRef) return
    group.show({ binding, triggerRef, state, label, placement, className, offset })
    return () => group.hide(triggerRef)
  }, [group, open, triggerRef, label, placement, className, offset])
  if (group || (state && !state.isOpen && state.shouldSkipAnimation)) return null
  return <Tooltip className={className} placement={placement} offset={offset}>{label}</Tooltip>
}

function TooltipGroupItem({ label, children, placement = 'top' }: { label: string; children: ReactNode; placement?: TooltipProps['placement'] }) {
  return <TooltipTrigger delay={500} closeDelay={100}>
    {children}
    <GroupTooltipContent label={label} placement={placement} className="tooltip" offset={6} />
  </TooltipTrigger>
}

function DefaultTooltipGroup({ children }: { children: ReactNode }) {
  return <SharedTooltipGroup reduced={useTheme().reducedMotion}>{children}</SharedTooltipGroup>
}

export const TooltipGroup = Object.assign(DefaultTooltipGroup, { Item: TooltipGroupItem })
