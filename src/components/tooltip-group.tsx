'use client'

import { Component, createContext, createRef, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Tooltip, TooltipContext, TooltipTrigger, TooltipTriggerStateContext, type TooltipProps } from 'react-aria-components/Tooltip'
import { useSlottedContext } from 'react-aria-components/slots'
import { TooltipFocus } from './tooltip-focus.js'
import { useTheme } from '../theme.js'
import { bubbleSize, measureGroup } from './tooltip-placement.js'
import { useTooltipTarget, type TriggerState } from './tooltip-target.js'

type Item = {
  binding: TooltipProps
  triggerRef: RefObject<Element | null>
  state: TriggerState
  setLongGap: (value: boolean) => void
  label: string
  placement: TooltipProps['placement']
  className: string
  offset: number
}
type Active = Item & { anchor: Element | null; session: number; position: Pick<Item, 'placement' | 'offset'> }
type GroupActions = {
  triggers: Set<Element>
  show: (item: Item) => void
  hide: (ref: Item['triggerRef'], handoff: boolean) => void
}
const GroupContext = createContext<GroupActions | null>(null)

// The bubble scales linearly in eased time but the text needs the reciprocal.
// Bound the scale ratio between samples on each axis. A ratio of 1.18 keeps
// the interpolated glyph error (r - 1)² / (4r) below 0.7% for ordinary sizes.
function letteringFrames(sx: number, sy: number) {
  const offsets = new Set([0, 1])
  for (const scale of [sx, sy]) {
    const steps = Math.min(24, Math.ceil(Math.abs(Math.log(scale)) / Math.log(1.18)))
    for (let i = 1; i < steps; i++) {
      offsets.add((scale ** (1 - i / steps) - scale) / (1 - scale))
    }
  }
  return [...offsets].sort((a, b) => a - b).map(offset => ({
    offset,
    scale: `${1 / (sx + (1 - sx) * offset)} ${1 / (sy + (1 - sy) * offset)}`,
    transformOrigin: 'center',
    opacity: .35 + .65 * offset,
  }))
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
    const { item } = this.props
    if (node?.getAnimations && previous.item.state.isOpen && !item.state.isOpen && this.movement?.playState === 'running') {
      void this.finishInterruptedExit(node, item)
    }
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
    this.lettering = this.label.current?.animate(letteringFrames(sx, sy), options)
  }

  // WebKit can replace the exit transitions when the handoff finishes.
  // A cancelled transition rejects React Aria's exit promise. Let any
  // replacement finish, then release only the same still-closing bubble.
  private async finishInterruptedExit(node: HTMLDivElement, item: Active) {
    const running = () => node.getAnimations().filter(a => a.playState === 'running')
    const result = await Promise.allSettled(running().map(a => a.finished))
    if (!result.some(a => a.status === 'rejected')) return
    while (this.props.item === item && this.bubble.current === node && node.hasAttribute('data-exiting')) {
      const active = running()
      if (!active.length) return this.props.clear(item.triggerRef)
      await Promise.allSettled(active.map(a => a.finished))
    }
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
    const { state, binding, className, position, label } = this.props.item
    return <TooltipTriggerStateContext.Provider value={state}>
      <TooltipContext.Provider value={binding}>
        <TooltipFocus><Tooltip ref={this.rememberBubble} className={className} {...position}
          style={bubbleSize}>
          <span style={{ display: 'block', overflow: 'hidden' }}>
            <span ref={this.label} style={{ display: 'block' }}>{label}</span>
          </span>
        </Tooltip></TooltipFocus>
      </TooltipContext.Provider>
    </TooltipTriggerStateContext.Provider>
  }
}

export function SharedTooltipGroup({ children, reduced }: { children: ReactNode; reduced: boolean }) {
  const [active, setActive] = useState<Active | null>(null)
  const pending = useRef<number | undefined>(undefined)
  const cancel = useCallback(() => {
    window.clearTimeout(pending.current)
    pending.current = undefined
  }, [])
  useLayoutEffect(() => cancel, [cancel])
  const triggers = useMemo(() => new Set<Element>(), [])
  const actions = useMemo<GroupActions>(() => ({
    triggers,
    show(item) {
      cancel()
      const anchor = item.triggerRef.current
      const { adjacent, position } = measureGroup(anchor, triggers, item)
      setActive(last => {
        const same = last?.triggerRef === item.triggerRef
        // Shift+Tab can focus an earlier sibling before React reattaches the
        // previous ref. Check the last bound element while it's still connected.
        const before = last?.triggerRef.current ?? last?.anchor
        const nearby = !same && before && adjacent.has(before)
        return { ...item, anchor, position, state: { ...item.state, shouldSkipAnimation: !!nearby },
          session: (last?.session ?? 0) + (last && !same && !nearby ? 1 : 0) }
      })
    },
    hide(ref, handoff) {
      const close = () => setActive(last => last?.triggerRef === ref && last.state.isOpen
        ? { ...last, state: { ...last.state, isOpen: false, shouldSkipAnimation: false } } : last)
      // With no exit animation, blur unmounts the bubble before focus arrives.
      // Let only another trigger in this group take it in the same focus change.
      cancel()
      if (handoff) pending.current = window.setTimeout(() => {
        pending.current = undefined
        close()
      }, 0)
      else close()
    },
  }), [cancel, triggers])
  useLayoutEffect(() => {
    const anchor = active?.anchor
    const view = anchor?.ownerDocument.defaultView
    if (!active?.state.isOpen || !anchor || !view) return
    active.setLongGap(active.position.offset > active.offset)
    const resize = () => {
      const { position } = measureGroup(anchor, triggers, active)
      if (position.placement === active.position.placement && position.offset === active.position.offset) return
      setActive(last => last === active ? { ...active, position } : last)
    }
    // A toolbar can wrap while individual buttons keep their original size.
    const observer = view.ResizeObserver && new view.ResizeObserver(resize)
    if (anchor.parentElement) observer?.observe(anchor.parentElement)
    view.addEventListener('resize', resize)
    return () => {
      observer?.disconnect()
      view.removeEventListener('resize', resize)
    }
  }, [active, triggers])
  const clear = useCallback((ref: Item['triggerRef']) => {
    setActive(last => last?.triggerRef === ref && !last.state.isOpen ? null : last)
  }, [])
  return <GroupContext.Provider value={actions}>
    {children}
    {active && <MovingTooltip key={active.session} item={active} reduced={reduced} clear={clear} />}
  </GroupContext.Provider>
}

type ContentProps = Pick<Item, 'label' | 'placement' | 'className' | 'offset'>

function GroupTooltipContent({ label, placement, className, offset, setLongGap }: ContentProps & Pick<Item, 'setLongGap'>) {
  const group = useContext(GroupContext)
  const state = useContext(TooltipTriggerStateContext)
  const binding = useSlottedContext(TooltipContext)
  const triggerRef = binding?.triggerRef
  const open = state?.isOpen
  useTooltipTarget(triggerRef, state, group?.triggers)
  // The React Aria trigger owns timers, dismissal, focus and aria-describedby.
  // Only an open trigger hands its public context to the shared portal.
  useLayoutEffect(() => {
    if (!group || !open || !state || !binding || !triggerRef) return
    group.show({ binding, triggerRef, state, label, placement, className, offset, setLongGap })
    const trigger = triggerRef.current
    let handoff = false
    const onBlur = (event: Event) => {
      const next = (event as FocusEvent).relatedTarget
      handoff = next instanceof Element && group.triggers.has(next)
    }
    const close = () => state.close(true)
    const onKey = (event: Event) => {
      if ('key' in event && typeof event.key === 'string'
        && !['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) close()
    }
    trigger?.addEventListener('blur', onBlur)
    trigger?.addEventListener('pointerdown', close)
    trigger?.addEventListener('keydown', onKey)
    return () => {
      trigger?.removeEventListener('blur', onBlur)
      trigger?.removeEventListener('pointerdown', close)
      trigger?.removeEventListener('keydown', onKey)
      group.hide(triggerRef, handoff)
    }
  }, [group, open, triggerRef, label, placement, className, offset, setLongGap])
  if (group || (state && !state.isOpen && state.shouldSkipAnimation)) return null
  return <TooltipFocus><Tooltip className={className} placement={placement} offset={offset}>{label}</Tooltip></TooltipFocus>
}

export function SharedTooltip({ children, ...content }: ContentProps & { children: ReactNode }) {
  const group = useContext(GroupContext)
  const [open, setOpen] = useState(false)
  // Only a label beyond an intervening row needs extra time to reach it.
  const [longGap, setLongGap] = useState(false)
  // React Aria treats any keydown as a press, including Shift before Tab.
  // Keep its warmup cancellation. Once open, let focus move between neighbors
  // and close on actual activation, Escape or blur.
  return <TooltipTrigger delay={500} closeDelay={longGap ? 180 : 100} isOpen={open} onOpenChange={setOpen} shouldCloseOnPress={!group || !open}>
    {children}
    <GroupTooltipContent {...content} setLongGap={setLongGap} />
  </TooltipTrigger>
}

function TooltipGroupItem({ label, children, placement = 'top' }: { label: string; children: ReactNode; placement?: TooltipProps['placement'] }) {
  return <SharedTooltip label={label} placement={placement} className="tooltip" offset={6}>{children}</SharedTooltip>
}

function DefaultTooltipGroup({ children }: { children: ReactNode }) {
  return <SharedTooltipGroup reduced={useTheme().reducedMotion}>{children}</SharedTooltipGroup>
}

export const TooltipGroup = Object.assign(DefaultTooltipGroup, { Item: TooltipGroupItem })
