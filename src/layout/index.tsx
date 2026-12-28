'use client'

// Historical public adapter from shadcn/ui (MIT), copyright (c) 2023 shadcn.
// Revision 0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4, registry/bases/aria/ui/resizable.tsx.
// Ethen UI owns the layout solver, interaction, element structure and refs below.
import {
  Children, Fragment, createContext, isValidElement, useContext, useId, useImperativeHandle,
  useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type Ref,
} from 'react'
import { cn } from '../lib/cn.js'
import { mergeRefs } from '../lib/react-tools.js'
import { clamp, divide, fit, percent, type Bounds, type Dimension, type Layout, type Metrics, type PanelSize } from './sizes.js'

type Base = Omit<HTMLAttributes<HTMLDivElement>, 'id' | 'onResize'> & {
  id?: string | number
  disabled?: boolean
  elementRef?: Ref<HTMLDivElement>
}
export interface ResizablePanelGroupProps extends Base {
  orientation?: 'horizontal' | 'vertical'
  defaultLayout?: Layout
  disableCursor?: boolean
  resizePreviewMode?: 'panel' | 'separator'
  resizeTargetMinimumSize?: { coarse: number; fine: number }
  snapBehavior?: 'on-drag' | 'on-release'
  onLayoutChange?: (layout: Layout) => void
  onLayoutChanged?: (layout: Layout, meta: {isUserInteraction:boolean; requestedLayout?:Layout}) => void
  groupRef?: Ref<{getLayout:() => Layout; setLayout:(layout:Layout) => Layout}>
}
export interface ResizablePanelProps extends Base {
  defaultSize?: Dimension
  minSize?: Dimension
  maxSize?: Dimension
  collapsible?: boolean
  collapsedSize?: Dimension
  collapsedThreshold?: Dimension
  snapSizes?: readonly Dimension[]
  groupResizeBehavior?: 'preserve-relative-size' | 'preserve-pixel-size'
  onResize?: (size: PanelSize, id: string | number | undefined, previous?: PanelSize) => void
  panelRef?: Ref<{
    collapse:() => void; expand:() => void; getSize:() => PanelSize
    isCollapsed:() => boolean; resize:(size:Dimension) => void
  }>
}
export interface ResizableHandleProps extends Omit<Base,'role'|'tabIndex'> {
  withHandle?: boolean
  disableDoubleClick?: boolean
  preview?: ReactNode
}

type Split = {
  index: number
  ids: string[]
  metrics: Metrics
  sizes: number[]
  bounds: Bounds[]
  disabled: boolean
  vertical: boolean
  cursor: boolean
  previewOnly: boolean
  snapOnRelease: boolean
  commit: (sizes:number[], user:boolean, active?:boolean) => void
}
const Slot = createContext<Split | null>(null)
function useSplit() {
  const value = useContext(Slot)
  if (!value) throw new Error('ResizablePanel and ResizableHandle require a ResizablePanelGroup.')
  return value
}

const blank = { length:0, em:16, rem:16, vw:0, vh:0 }
function flatten(children:ReactNode): ReactNode[] {
  // Children.map scopes a fragment's child keys to that fragment.
  return Children.map(children, child =>
    isValidElement<{children?:ReactNode}>(child) && child.type === Fragment ? flatten(child.props.children) : child) ?? []
}

export function ResizablePanelGroup({
  children, id, className, groupRef, elementRef, orientation = 'horizontal', disabled, disableCursor,
  defaultLayout, onLayoutChange, onLayoutChanged, resizePreviewMode, resizeTargetMinimumSize, snapBehavior, style, ...props
}: ResizablePanelGroupProps) {
  const generated = useId()
  const host = useRef<HTMLDivElement>(null)
  const attach = useMemo(() => mergeRefs(host,elementRef),[elementRef])
  const [metrics,setMetrics] = useState<Metrics>(blank)
  const [request,setRequest] = useState<{layout: Layout; length:number; user:boolean; active:boolean}>()
  const nodes = flatten(children)
  const panels = nodes.flatMap(node => isValidElement<ResizablePanelProps>(node) && node.type === ResizablePanel ? [node.props] : [])
  const ids = panels.map((p,i) => String(p.id ?? generated + '-' + i))
  const vertical = orientation === 'vertical'
  const count = panels.length
  useLayoutEffect(() => {
    const root = host.current!
    const win = root.ownerDocument.defaultView!
    function measure() {
      const css = win.getComputedStyle(root)
      const padding = vertical ? parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)
        : parseFloat(css.paddingLeft) + parseFloat(css.paddingRight)
      let length = (vertical ? root.clientHeight : root.clientWidth) - (padding || 0)
      for (const grip of root.querySelectorAll<HTMLElement>(':scope > [data-separator]')) {
        length -= vertical ? grip.offsetHeight : grip.offsetWidth
      }
      const next = { length:Math.max(0,length), rem:parseFloat(win.getComputedStyle(root.ownerDocument.documentElement).fontSize) || 16,
        em:parseFloat(css.fontSize) || 16, vw:win.innerWidth / 100, vh:win.innerHeight / 100 }
      setMetrics(old => Object.keys(next).every(k => old[k as keyof Metrics] === next[k as keyof Metrics]) ? old : next)
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(root)
    win.addEventListener('resize',measure)
    return () => { observer?.disconnect(); win.removeEventListener('resize',measure) }
  },[count,vertical])

  const bounds: Bounds[] = panels.map(panel => {
    const min = percent(panel.minSize,metrics,0)
    const rest = panel.collapsible ? Math.min(min,percent(panel.collapsedSize,metrics,0)) : undefined
    return {
      min, rest, max:Math.max(min,percent(panel.maxSize,metrics,100)),
      threshold:percent(panel.collapsedThreshold,metrics,((rest ?? 0)+min)/2),
      snap:(panel.snapSizes ?? []).map(size => percent(size,metrics,0)),
    }
  })
  function layout(values: number[]): Layout { return Object.fromEntries(ids.map((key,i) => [key,values[i]])) }
  const sizesFor = (target:Layout | undefined, length:number) => {
    const requested = panels.map((panel,i) => {
      const v = target?.[ids[i]]
      if (v !== undefined && Number.isFinite(v)) {
        const rest = bounds[i].rest
        return rest != null && v <= bounds[i].threshold ? rest : clamp(v)
      }
      return panel.defaultSize == null ? undefined : percent(panel.defaultSize,metrics,100/count)
    })
    if (length && metrics.length && length !== metrics.length) {
      const fixed = panels.map(p => p.groupResizeBehavior === 'preserve-pixel-size')
      const pinned = requested.map((n,i) => fixed[i] && n != null ? n * length / metrics.length : undefined)
      const left = Math.max(0, 100 - pinned.reduce<number>((acc,n) => acc+(n ?? 0),0))
      const relative = requested.reduce<number>((acc,n,i) => acc+(fixed[i] ? 0 : n ?? 0),0)
      requested.forEach((n,i) => {
        if (n != null) requested[i] = pinned[i] ?? (relative ? n * left / relative : n)
      })
    }
    return fit(requested,bounds)
  }
  const sizes = sizesFor(request?.layout ?? defaultLayout, request?.length ?? 0)
  function commit(next:number[], user:boolean, active = false) {
    setRequest({layout:layout(next),user,active,length:metrics.length})
  }
  useImperativeHandle(groupRef, () => ({
    getLayout:() => layout(sizes),
    setLayout(next) {
      setRequest({layout:{...next},user:false,active:false,length:metrics.length})
      return layout(sizesFor(next,metrics.length))
    },
  }))
  const last = useRef({stamp:'',active:false})
  useLayoutEffect(() => {
    const current = layout(sizes)
    const stamp = JSON.stringify(current)
    const active = !!request?.active
    const previous = last.current
    last.current = { stamp, active }
    if (previous.stamp !== stamp) onLayoutChange?.(current)
    if (!active && (previous.stamp !== stamp || previous.active)) {
      onLayoutChanged?.(current, {isUserInteraction:!!request?.user && request.length === metrics.length,
        requestedLayout:request?.layout ?? defaultLayout})
    }
  })
  let index = -1
  return <div {...props} id={id == null ? undefined : String(id)} ref={attach} data-slot="resizable-panel-group"
    data-resizing={request?.active || undefined} className={cn('eu-resizable-group',className)} aria-orientation={orientation}
    style={{...style, ...resizeTargetMinimumSize && {
      '--eu-fine-target':resizeTargetMinimumSize.fine+'px','--eu-coarse-target':resizeTargetMinimumSize.coarse+'px',
    }}}>
    {nodes.map((node,k) => {
      if (!isValidElement(node) || (node.type !== ResizablePanel && node.type !== ResizableHandle)) return node
      const handle = node.type === ResizableHandle
      if (!handle) index++
      const locked = !!(disabled || panels[index]?.disabled || handle && panels[index+1]?.disabled)
      return <Slot.Provider key={node.key ?? k} value={{index,metrics,ids,bounds,sizes,disabled:locked,vertical,commit,
        cursor:!disableCursor,previewOnly:resizePreviewMode === 'separator',snapOnRelease:snapBehavior === 'on-release'}}>
        {node}
      </Slot.Provider>
    })}
  </div>
}

export function ResizablePanel({
  id, panelRef, elementRef, onResize, style, children,
  defaultSize, minSize, maxSize, collapsible, collapsedSize, collapsedThreshold, snapSizes,
  groupResizeBehavior, disabled, ...attrs
}: ResizablePanelProps) {
  const {index, ids, sizes, metrics, bounds, commit, disabled:locked} = useSplit()
  const n = sizes[index]
  const current = {asPercentage:n, inPixels:n * metrics.length / 100}
  const previous = useRef<PanelSize | undefined>(undefined)
  const lastOpen = useRef(0)
  const collapsed = collapsible && n === bounds[index].rest
  useLayoutEffect(() => {
    if (!collapsed) lastOpen.current = n
    const prev = previous.current
    if (prev && prev.inPixels === current.inPixels && prev.asPercentage === n) return
    previous.current = current
    onResize?.(current,id,prev)
  })
  function resize(target: number) {
    if (sizes.length < 2 || disabled || locked) return
    const right = index < sizes.length - 1
    commit(divide(sizes,bounds,right ? index : index-1,right ? target-n : n-target,0),false)
  }
  useImperativeHandle(panelRef,() => ({
    getSize:() => current, isCollapsed:() => !!collapsed,
    resize:size => resize(percent(size,metrics,n)),
    collapse:() => { if (collapsible) resize(bounds[index].rest!) },
    expand:() => { if (collapsed) resize(lastOpen.current || Math.max(bounds[index].min,100/sizes.length)) },
  }))
  return <div {...attrs} data-slot="resizable-panel" data-panel="" id={ids[index]} ref={elementRef}
    inert={collapsed || undefined} style={{overflow:'auto',...style,flexBasis:0,flexGrow:n,flexShrink:1,minWidth:0,minHeight:0}}>
    {children}
  </div>
}

export function ResizableHandle({
  id, withHandle = true, disabled, elementRef, disableDoubleClick, preview, className, style,
  onKeyDown, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture, onDoubleClick,
  children, ...props
}: ResizableHandleProps) {
  const {index:i,ids,metrics,sizes,bounds,vertical,disabled:locked,commit,cursor,previewOnly,snapOnRelease} = useSplit()
  const drag = useRef<{id:number; point:number; sign:number; start:number[]; delta:number} | null>(null)
  const [offset,setOffset] = useState<number>()
  const lastExpanded = useRef(0)
  const blocked = locked || disabled || i < 0 || i >= sizes.length - 1
  const b = bounds[i], other = bounds[i+1]
  const step = (el:HTMLElement) => !vertical && getComputedStyle(el).direction === 'rtl' ? -1 : 1
  const point = (event:React.PointerEvent) => vertical ? event.clientY : event.clientX
  const tolerance = metrics.length ? 600/metrics.length : 0
  function finish(cancel:boolean) {
    const d = drag.current
    if (!d) return
    drag.current = null
    setOffset(undefined)
    if (i >= 0 && i+1 < sizes.length && d.start.length === sizes.length) {
      commit(cancel ? d.start : divide(d.start,bounds,i,d.delta,tolerance),true)
    } else commit(sizes,false)
  }
  useLayoutEffect(() => {
    if (blocked) finish(true)
    if (offset === undefined) return
    const cancel = () => finish(true)
    window.addEventListener('blur',cancel)
    return () => window.removeEventListener('blur',cancel)
  })
  if (!b || !other) return null
  const total = sizes[i]+sizes[i+1]
  const lower = Math.max(b.rest ?? b.min,total-other.max)
  const upper = Math.min(b.max,total-(other.rest ?? other.min))
  function adjust(target:number) {
    commit(divide(sizes,bounds,i,target-sizes[i],0),true)
  }
  function nudge(delta: number) {
    // Pointer movement accumulates. Each key press starts at the last legal
    // size, so explicitly cross the gap between a collapsed pane and its min.
    const grow = delta > 0 ? i : i + 1
    const shrink = delta > 0 ? i + 1 : i
    const {min, rest} = bounds[shrink]
    let distance = Math.max(Math.abs(delta), bounds[grow].min - sizes[grow])
    if (rest != null && sizes[shrink] <= min) distance = Math.max(distance, sizes[shrink] - rest)
    adjust(sizes[i] + Math.sign(delta) * distance)
  }
  function toggle() {
    if (b.rest == null) return
    if (sizes[i] === b.rest) adjust(lastExpanded.current || Math.max(b.min,total/2))
    else { lastExpanded.current = sizes[i]; adjust(b.rest) }
  }
  const active = offset != null
  return <div role="separator" ref={elementRef} id={id == null ? undefined : String(id)}
    aria-label="调整面板大小" {...props} data-slot="resizable-handle" data-separator={active ? 'active' : 'idle'}
    tabIndex={blocked ? -1 : 0} aria-disabled={blocked || undefined} aria-orientation={vertical ? 'horizontal' : 'vertical'}
    aria-controls={ids[i]} aria-valuenow={Math.round(sizes[i])} aria-valuemin={Math.round(lower)} aria-valuemax={Math.round(upper)}
    className={cn('eu-resizable-handle',className)}
    style={{...style,cursor:!cursor || blocked ? undefined : vertical ? 'row-resize' : 'col-resize',touchAction:blocked ? 'auto' : 'none',
      ...(previewOnly && active && {translate: vertical ? '0 ' + offset + 'px' : offset + 'px 0',zIndex:2})}}
    onDoubleClick={event => {
      onDoubleClick?.(event)
      if (!blocked && !disableDoubleClick && !event.defaultPrevented) {
        if (b.rest != null) toggle()
        else adjust(total/2)
      }
    }}
    onKeyDown={event => {
      onKeyDown?.(event)
      if (event.defaultPrevented || blocked) return
      const key = event.key
      const delta = vertical ? key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0
        : (key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0) * step(event.currentTarget)
      if (key === 'Escape' && active) finish(true)
      else if (key === 'Home') adjust(lower)
      else if (key === 'End') adjust(upper)
      else if (key === 'Enter' && b.rest != null) toggle()
      else if (delta) nudge(delta*(event.shiftKey ? 1 : 5))
      else return
      event.preventDefault()
    }}
    onPointerDown={event => {
      onPointerDown?.(event)
      if (event.defaultPrevented || blocked || event.button !== 0 || !event.isPrimary || drag.current || !metrics.length) return
      event.preventDefault()
      const el = event.currentTarget
      el.focus({preventScroll:true})
      el.setPointerCapture(event.pointerId)
      // Pick up the current painted position when interrupting keyboard easing.
      const start = Array.from(el.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-panel]'),
        panel => parseFloat(getComputedStyle(panel).flexGrow))
      drag.current = {id:event.pointerId,point:point(event),sign:step(el),start,delta:0}
      setOffset(0)
      commit(start,true,true)
    }}
    onPointerMove={event => {
      onPointerMove?.(event)
      const d = drag.current
      if (blocked || !d || event.pointerId !== d.id || !metrics.length) return
      d.delta = (point(event)-d.point)*d.sign*100/metrics.length
      const next = divide(d.start,bounds,i,d.delta,snapOnRelease ? 0 : tolerance)
      if (previewOnly) setOffset((next[i]-d.start[i])*d.sign*metrics.length/100)
      else commit(next,true,true)
    }}
    onPointerUp={e => { onPointerUp?.(e); if (drag.current?.id === e.pointerId) finish(false) }}
    onPointerCancel={e => { onPointerCancel?.(e); if (drag.current?.id === e.pointerId) finish(true) }}
    onLostPointerCapture={e => { onLostPointerCapture?.(e); if (drag.current?.id === e.pointerId) finish(true) }}>
    {withHandle && <span className="eu-resizable-grip" aria-hidden="true" />}
    {children}{active && previewOnly && preview}
  </div>
}
