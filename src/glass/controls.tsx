'use client'

/*! Adapted from Desktop-UI-Kit controls, GPL-3.0-only.
 * Copyright EthenGod and contributors; revision 6e2c8a657069e7e8a73dc69a2fae6f25241def5b.
 * Native form and material contracts retained; Base UI behavior adapted to React Aria. */
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type FocusEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import {
  Button as AriaButton, Dialog as AriaDialog, DialogTrigger, Heading, Modal, ModalOverlay,
  Switch as AriaSwitch,
  type ButtonProps as AriaButtonProps, type TooltipProps as AriaTooltipProps,
} from 'react-aria-components'
import { ButtonContext } from 'react-aria-components/Button'
import { guardDisabledSwitch } from '../lib/switch-guard.js'
import { useButtonActions } from '../lib/button-actions.js'
import { OverlayScrollLock, useDialogEntryEscape, useOverlayInput } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'
import { SharedTooltip, SharedTooltipGroup } from '../components/tooltip-group.js'
import { fieldMessage } from '../components/field-message.js'
import { pointerBeyondViewport, pointerLeftViewport, pointerPressInterrupted } from '../lib/pointer-boundary.js'
import { observePickerScroll } from './picker-scroll.js'
import { ScrollArea } from '../components/scroll-area.js'
import { SelectionPane, useGlassReducedMotion } from './glass.js'
import { useGlassOverlayAnimations } from './overlay-lifecycle.js'
import { bendLens, type LensAxis } from './lens-spring.js'

const classes = (...values: (string | undefined | false)[]) => values.filter(Boolean).join(' ')

export interface GlassButtonProps extends Omit<AriaButtonProps, 'children' | 'className'> {
  children?: ReactNode
  className?: string
  variant?: 'primary' | 'outline' | 'ghost'
  size?: 'default' | 'small' | 'icon'
  pending?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function GlassButton({ variant = 'outline', size = 'default', pending = false, isPending,
  className, children, ...props }: GlassButtonProps) {
  const { value, actions } = useButtonActions({ ...props, isPending: pending || isPending })
  const { render } = actions
  return <ButtonContext value={value}><AriaButton {...actions} className={classes('dk-button', className)}
    data-variant={variant} data-size={size} render={actions.isPending ? (dom, state) => {
      const buttonProps = { ...dom, 'aria-busy': true as const }
      return render ? render(buttonProps, state) : <button {...buttonProps} />
    } : render}>
    {children}
  </AriaButton></ButtonContext>
}

export interface GlassFieldProps extends ComponentPropsWithoutRef<'input'> {
  label: string
  error?: string
  description?: string
  ref?: Ref<HTMLInputElement>
}

export function GlassField({ label, error, description, id, className, 'aria-describedby': describedBy, ...props }: GlassFieldProps) {
  const generated = useId()
  const inputId = id ?? generated
  const detail = [describedBy, description && inputId + '-description', error && inputId + '-error'].filter(Boolean).join(' ')
  return <div className={classes('dk-field', className)}>
    <label htmlFor={inputId}>{label}{props.required && <span className="eu-glass-required" aria-hidden="true">*</span>}</label>
    <input {...props} id={inputId} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={detail || undefined} />
    {description && <div id={inputId + '-description'} className="dk-muted">{description}</div>}
    {error && <div id={inputId + '-error'} className="dk-error">{fieldMessage(error)}</div>}
  </div>
}

export interface GlassSelectProps extends ComponentPropsWithoutRef<'select'> {
  label: string
  error?: string
  description?: string
  ref?: Ref<HTMLSelectElement>
}

// Read the native picker's resolved block side at entry and exit. The focused
// option can scroll completely out of its menu while keeping keyboard focus.
function positionPickerMotion(event: FocusEvent<HTMLDivElement>) {
  const option = event.target
  if (option.tagName !== 'OPTION') return
  if (event.relatedTarget?.tagName === 'OPTION' && event.currentTarget.contains(event.relatedTarget)) return
  const select = option.closest('select')
  if (!select) return
  const areas = getComputedStyle(select, '::picker(select)').getPropertyValue('position-area').split(' ')
  if (!areas[0] || areas[0] === 'none') return
  // Logical placement serializes block first. A physical Y keyword can follow the X keyword.
  const above = areas[0] === 'start' || areas[0] === 'self-start'
    || areas.some(area => ['top', 'y-start', 'self-y-start', 'block-start', 'self-block-start'].includes(area))
  const side = above ? 'above' : 'below'
  if (select.dataset.euPickerSide !== side) select.dataset.euPickerSide = side
}

// Let the browser dismiss the active option list before its enclosing dialog
// handles Escape. OS pickers do not dispatch DOM key events from their options.
function dismissPickerFirst(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Escape' || !(event.target instanceof HTMLOptionElement)) return
  const select = event.target.closest('select')
  if (select && getComputedStyle(select).appearance === 'base-select' && select.matches(':open')) {
    event.stopPropagation()
  }
}

/** Native selection, keyboard and form behavior; the popup has its own draggable lens. */
export function GlassSelect({ label, id, children, className, error, description, 'aria-describedby': describedBy, ...props }: GlassSelectProps) {
  const generated = useId()
  const selectId = id ?? generated
  const detail = [describedBy, description && selectId + '-description', error && selectId + '-error'].filter(Boolean).join(' ')
  const isPicker = !props.multiple && (props.size ?? 0) <= 1
  const picker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const anchor = picker.current
    if (!isPicker || !anchor || !globalThis.CSS?.supports?.('(appearance: base-select) and selector(::picker(select))')) return
    return observePickerScroll(anchor)
  }, [isPicker])
  const select = <select {...props} id={selectId} data-dk-picker={isPicker || undefined}
    aria-invalid={error ? true : props['aria-invalid']} aria-describedby={detail || undefined}>
    {isPicker && <>
      {/* Hide by default without matching Tailwind's important [hidden] reset.
          Supported custom pickers reveal these structural layers in glass.css. */}
      <hr style={{ display: 'none' }} aria-hidden="true" className="dk-picker-glass" />
      <hr style={{ display: 'none' }} aria-hidden="true" className="dk-picker-size" />
    </>}
    {children}
  </select>
  return <div className={classes('dk-field', className)}>
    <label htmlFor={selectId}>{label}{props.required && <span className="eu-glass-required" aria-hidden="true">*</span>}</label>
    {isPicker ? <div className="dk-picker-anchor" ref={picker} onFocusCapture={positionPickerMotion} onBlurCapture={positionPickerMotion}
      onKeyDown={dismissPickerFirst}>{select}</div> : select}
    {description && <div id={selectId + '-description'} className="dk-muted">{description}</div>}
    {error && <div id={selectId + '-error'} className="dk-error">{fieldMessage(error)}</div>}
  </div>
}

export interface GlassSwitchProps {
  id?: string
  label: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  pending?: boolean
  name?: string
  value?: string
  className?: string
}

export function GlassSwitch({ id, label, checked, defaultChecked, onCheckedChange, disabled = false,
  pending = false, className, name, value }: GlassSwitchProps) {
  const control = useRef<HTMLLabelElement>(null)
  const reduced = useGlassReducedMotion()
  const motionReduced = useRef(reduced)
  motionReduced.current = reduced
  useEffect(() => {
    const target = control.current!
    const doc = target.ownerDocument
    const win = doc.defaultView!
    const track = target.querySelector<HTMLElement>('.dk-switch')!
    const thumb = track.querySelector<HTMLElement>('.dk-thumb')!
    const systemReduced = win.matchMedia('(prefers-reduced-motion: reduce)')
    const canAnimate = () => !systemReduced.matches && !motionReduced.current
    let moving = 0
    let press: AbortController | undefined
    let cancelled = false
    let cancelGesture: (() => void) | undefined
    function stopMoving() {
      win.clearTimeout(moving)
      track.removeAttribute('data-eu-switch-moving')
    }
    function startMoving() {
      win.clearTimeout(moving)
      track.toggleAttribute('data-eu-switch-moving', true)
      moving = win.setTimeout(stopMoving, 200)
    }
    // Committed changes move the lens even without a pointer. This covers
    // keyboard presses and external updates without simulating any input.
    const selection = new win.MutationObserver(records => {
      if (track.hasAttribute('data-disabled')) {
        stopMoving()
        cancelGesture?.()
        return
      }
      if (records.some(record => record.attributeName === 'data-checked')) startMoving()
    })
    selection.observe(track, { attributes: true, attributeFilter: ['data-checked', 'data-disabled'] })
    let lastDirection: number | undefined
    const axisObserver = win.ResizeObserver && new win.ResizeObserver(([entry]) => {
      if (!entry.contentRect.height) return
      const next = entry.contentRect.width ? 1 : -1
      if (lastDirection !== undefined && next !== lastDirection) cancelGesture?.()
      lastDirection = next
      // The ordinary dir case needs no write or second style pass.
      const inherited = entry.contentRect.height > 2 ? -1 : 1
      if (next !== inherited) track.style.setProperty('--eu-switch-sign', String(next))
      else track.style.removeProperty('--eu-switch-sign')
    })
    axisObserver?.observe(track.querySelector('.eu-glass-direction')!)
    const input = target.querySelector<HTMLInputElement>('input')!
    function watchPress(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary || press || input.matches(':disabled') || target.closest('[inert]')) return
      cancelled = false
      press = new win.AbortController()
      const { pointerId, pointerType, clientX, clientY } = event
      const options = { capture: true, passive: true, signal: press.signal }
      const mayDrag = track.contains(event.target as Node)
      const style = mayDrag ? win.getComputedStyle(track) : null
      const rtl = style?.direction === 'rtl'
      const travel = Number(style?.getPropertyValue('--eu-switch-travel')) || 0
      // Pointer coordinates include ancestor transforms and zoom. Convert once
      // at pickup, using the same 16-unit travel as the animated aperture.
      const scale = mayDrag ? track.getBoundingClientRect().width / track.offsetWidth || 1 : 1
      const initial = input.checked ? travel : 0
      let dragging = false
      let frame = 0, dragX = clientX
      let overpull = 0, lastPullFrame: number | undefined
      const lens: LensAxis = { strain: 0, velocity: 0 }
      let impulse = 0, impulseUntil = 0, lastEvent = event.timeStamp
      let handoff: { offset: number; lastFrame: number; elapsed: number } | undefined

      function clear() {
        win.cancelAnimationFrame(frame)
        press?.abort()
        press = undefined
        cancelGesture = undefined
        if (!dragging) return
        // Keep the same clear lens through the release or the cancelled return.
        if (!input.matches(':disabled') && !target.closest('[inert]')) startMoving()
        track.removeAttribute('data-eu-switch-dragging')
        track.style.removeProperty('--eu-switch-drag-x')
        track.style.removeProperty('--eu-switch-drag-overpull')
        track.style.removeProperty('--eu-switch-pull-force')
        track.style.removeProperty('--eu-switch-strain')
        if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId)
      }
      function cancelPress() {
        // Reset React Aria's pending click without ending our accepted gesture.
        target.dispatchEvent(new win.PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType }))
      }
      function cancel() {
        clear()
        cancelled = true
        cancelPress()
      }
      cancelGesture = cancel
      const disabled = () => input.matches(':disabled') || Boolean(target.closest('[inert]'))
      const direction = rtl ? -1 : 1
      const proposed = (x: number) => initial + (x - clientX) * direction / scale
      const position = (x: number) => Math.max(0, Math.min(travel, proposed(x)))
      function paintDrag(now: number) {
        const offset = position(dragX)
        const motion = canAnimate()
        let remaining = 0
        if (handoff && motion) {
          handoff.elapsed += Math.max(0, Math.min(32, now - handoff.lastFrame))
          handoff.lastFrame = now
          remaining = Math.max(0, 1 - handoff.elapsed / 105)
        }
        const compensation = (handoff?.offset ?? 0) * remaining * remaining * (3 - 2 * remaining)
        const visible = Math.max(0, Math.min(travel, offset + compensation))
        // The center follows the pointer. Ease only the resisted extension
        // at either end, and use the same force to expand the single lens.
        const desired = motion ? 2.4 * Math.tanh((proposed(dragX) - offset) / 18) : 0
        const step = Math.max(0, Math.min(32, now - (lastPullFrame ?? now - 16)))
        overpull = motion ? desired + (overpull - desired) * Math.exp(-step / 34) : 0
        const pulling = Math.abs(desired - overpull) > .02
        if (!pulling) overpull = desired
        track.style.setProperty('--eu-switch-drag-x', String(visible))
        track.style.setProperty('--eu-switch-drag-overpull', String(overpull))
        const force = Math.abs(overpull) / 2.4
        track.style.setProperty('--eu-switch-pull-force', String(force))
        let springMoving = false
        if (motion) {
          const push = now < impulseUntil ? impulse : 0
          const steps = Math.max(1, Math.ceil(step / 8))
          for (let i = 0; i < steps; i++) bendLens(lens, push, step / steps / 1000)
          springMoving = Boolean(push) || Math.abs(lens.strain) > .005 || Math.abs(lens.velocity) > .08
          const strain = springMoving ? Math.max(-1, Math.min(1, lens.strain)) * (1 - .72 * force) : 0
          track.style.setProperty('--eu-switch-strain', String(strain))
        }
        frame = remaining || pulling || springMoving ? win.requestAnimationFrame(paintDrag) : 0
        lastPullFrame = frame ? now : undefined
        if (!remaining) handoff = undefined
      }
      win.addEventListener('pointerup', event => {
        if (event.pointerId !== pointerId) return
        if (disabled() || pointerBeyondViewport(event, win) ||
          (dragging && (win.getComputedStyle(track).direction === 'rtl') !== rtl)) { cancel(); return }
        const changed = dragging && (position(event.clientX) > travel / 2) !== input.checked
        clear()
        // Press feedback has ended; activate the native checkbox once so
        // controlled state, callbacks, and form participation stay in React Aria.
        if (changed) input.click()
      }, options)
      win.addEventListener('pointercancel', event => {
        if (event.pointerId === pointerId && event.isTrusted) cancel()
      }, options)
      target.addEventListener('lostpointercapture', event => {
        if (event.target === target && event.pointerId === pointerId && dragging) cancel()
      }, options)
      win.addEventListener('blur', event => {
        if (event.target === win) cancel()
      }, options)
      win.addEventListener('pointerout', event => {
        if (event.pointerId === pointerId && pointerLeftViewport(event, win)) cancel()
      }, options)
      win.addEventListener('pointermove', event => {
        if (event.pointerId !== pointerId) return
        if (disabled() || pointerPressInterrupted(event, win)) { cancel(); return }
        if (!mayDrag || travel <= 0) return
        if (!dragging) {
          const dx = Math.abs(event.clientX - clientX), dy = Math.abs(event.clientY - clientY)
          const threshold = pointerType === 'touch' ? 9 : 6
          if (dy >= threshold && dy >= dx) { cancel(); return }
          if (dx < threshold || dx < dy * 1.25) return
          if (canAnimate() && track.hasAttribute('data-eu-switch-moving')) {
            const x = parseFloat(win.getComputedStyle(thumb).translate)
            const painted = rtl ? travel - x : x
            if (Number.isFinite(painted) && Math.abs(painted - initial) > .6) {
              // A new drag can catch the capsule during a click, keyboard
              // change, or elastic return. Continue from its painted frame.
              handoff = { offset: painted - position(event.clientX), lastFrame: win.performance.now(), elapsed: 0 }
            }
          }
          dragging = true
          cancelled = true
          cancelPress()
          target.setPointerCapture(pointerId)
          track.setAttribute('data-eu-switch-dragging', '')
        }
        const dx = (event.clientX - dragX) / scale
        if (canAnimate() && dx) {
          const elapsed = Math.max(8, Math.min(56, event.timeStamp - lastEvent))
          impulse = Math.tanh(dx / elapsed * 1.6)
          impulseUntil = win.performance.now() + 58
        }
        lastEvent = event.timeStamp
        dragX = event.clientX
        if (!frame) paintDrag(handoff?.lastFrame ?? win.performance.now())
      }, options)
      doc.addEventListener('visibilitychange', () => { if (doc.hidden) cancel() }, options)
    }
    function preventCancelledClick(event: MouseEvent) {
      // Browsers can still click the original label when the interrupted
      // pointer returns held. Keyboard and assistive activation have no click count.
      if (!cancelled || event.detail === 0) return
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    target.addEventListener('pointerdown', watchPress, { passive: true })
    target.addEventListener('click', preventCancelledClick, true)
    return () => {
      target.removeEventListener('pointerdown', watchPress)
      target.removeEventListener('click', preventCancelledClick, true)
      selection.disconnect()
      axisObserver?.disconnect()
      track.style.removeProperty('--eu-switch-sign')
      cancelGesture?.()
      stopMoving()
    }
  }, [])
  return <AriaSwitch ref={control} id={id} onPointerDownCapture={guardDisabledSwitch} aria-label={label} isSelected={checked} defaultSelected={defaultChecked}
    onChange={onCheckedChange} isDisabled={disabled || pending} name={name} value={value}
    aria-busy={pending || undefined} className={classes('eu-glass-switch', className)}>
    {state => <span className="dk-switch" data-checked={state.isSelected || undefined}
      data-disabled={state.isDisabled || undefined} data-focus-visible={state.isFocusVisible || undefined}
      aria-busy={pending || undefined}>
      <span className="dk-thumb" />
      <span className="eu-switch-track-pigment" aria-hidden="true" />
      <span className="eu-glass-direction" aria-hidden="true" />
    </span>}
  </AriaSwitch>
}

export interface GlassSegmentedProps<Value extends string = string> {
  label: string
  value: Value
  options: ReadonlyArray<{ value: Value; label: string; disabled?: boolean }>
  onChange: (value: Value) => void
  name?: string
  className?: string
}

/** The upstream glass radio group uses one physical selection pane, with roving focus. */
export function GlassSegmented<Value extends string>({ label, value, options, onChange, name, className }: GlassSegmentedProps<Value>) {
  const id = useId()
  const track = useRef<HTMLDivElement>(null)
  const enabled = options.filter(option => !option.disabled)
  const active = enabled.find(option => option.value === value) ?? enabled[0]
  function choose(next: Value) { if (value !== next) onChange(next) }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const direction = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }[event.key]
    if ((!direction && event.key !== 'Home' && event.key !== 'End') || !enabled.length) return
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
      : (index + direction! + enabled.length) % enabled.length
    event.preventDefault()
    track.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[next]?.focus()
    choose(enabled[next].value)
  }
  return <fieldset className={classes('dk-segmented', className)}><legend id={id}>{label}</legend>
    <div className="dk-segments" ref={track} role="radiogroup" aria-labelledby={id}>
      <SelectionPane />
      {options.map(option => <button key={option.value} type="button" role="radio"
        aria-checked={value === option.value} disabled={option.disabled} tabIndex={option === active ? 0 : -1}
        onKeyDown={event => navigate(event, enabled.indexOf(option))}
        onClick={() => choose(option.value)}>
        <span className="eu-glass-segment-label" data-eu-label={option.label}><span>{option.label}</span></span>
      </button>)}
    </div>
    {name && enabled.some(option => option.value === value) && <input type="hidden" name={name} value={value} />}
  </fieldset>
}

export interface GlassDialogProps {
  /** Button contents. Omit when an external control manages open/onOpenChange. */
  trigger?: ReactNode
  title: string
  description?: string
  children?: ReactNode
  actions?: ReactNode
  variant?: 'dialog' | 'sheet'
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  closeLabel?: string
  /** Accessible name for the header close button, independent of the title. */
  closeButtonLabel?: string
  /** Place a nested layer in a stable, themed host outside a transformed ancestor. */
  portalContainer?: HTMLElement | null
  /** Applied to the material Modal, for sizing a dialog or sheet. */
  className?: string
  hideFooter?: boolean
}

/** Four-sided floating sheet and modal, portalled inside the nearest GlassTheme. */
export function GlassDialog({ trigger, title, description, children, actions, variant = 'dialog',
  open, defaultOpen, onOpenChange, closeLabel = '关闭', closeButtonLabel, portalContainer, className, hideFooter = false }: GlassDialogProps) {
  const descriptionId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false)
  const isOpen = open ?? uncontrolledOpen
  const { onEnter, onExit } = useGlassOverlayAnimations(isOpen)
  const changeOpen = (next: boolean) => {
    if (open === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }
  const hasTrigger = trigger != null
  const dialogRef = useDialogEntryEscape(() => changeOpen(false))
  const overlayRef = useOverlayInput<HTMLDivElement>()
  const overlay = usePortalReady(portalContainer) && <ModalOverlay ref={overlayRef} className="eu-glass-overlay" isDismissable onEnter={onEnter} onExit={onExit}
    UNSTABLE_portalContainer={portalContainer ?? undefined}
    {...(!hasTrigger ? { isOpen, onOpenChange: changeOpen } : {})}>
      <OverlayScrollLock />
      <div className="eu-glass-shade" aria-hidden="true" />
      <Modal className={classes('dk-dialog', className)} data-variant={variant}>
        <AriaDialog ref={dialogRef} className="eu-glass-dialog-content" aria-describedby={description ? descriptionId : undefined}>
          {({ close }) => <>
            <header className="dk-dialog-header">
              <div><Heading slot="title" tabIndex={-1}>{title}</Heading>{description && <p id={descriptionId}>{description}</p>}</div>
              <GlassButton size="icon" variant="ghost" aria-label={closeButtonLabel ?? `${closeLabel}${title}`} onPress={close}>
                <svg data-eu-icon-action="dismiss" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true"><path d="m9 9 10 10m0-10L9 19" /></svg>
              </GlassButton>
            </header>
            {children != null && <ScrollArea label={title + "内容"} className="eu-scroll-body" viewport={<div className="dk-dialog-body" />}>{children}</ScrollArea>}
            {!hideFooter && <div className="dk-dialog-actions"><GlassButton onPress={close}>{closeLabel}</GlassButton>{actions}</div>}
          </>}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  return hasTrigger ? <DialogTrigger isOpen={isOpen} onOpenChange={changeOpen}>
    <GlassButton>{trigger}</GlassButton>{overlay}
  </DialogTrigger> : overlay
}

export interface GlassTooltipProps {
  label: string
  children: ReactNode
  placement?: AriaTooltipProps['placement']
}

export function GlassTooltipGroup({ children }: { children: ReactNode }) {
  return <SharedTooltipGroup reduced={useGlassReducedMotion()}>{children}</SharedTooltipGroup>
}

export function GlassTooltip({ label, children, placement = 'top' }: GlassTooltipProps) {
  return <SharedTooltip label={label} placement={placement} className="dk-tooltip" offset={8}>{children}</SharedTooltip>
}
