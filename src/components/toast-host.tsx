'use client'

import { Toast } from '@base-ui/react/toast'
import { ChevronDown, LoaderCircle, X } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useUNSAFE_PortalContext } from 'react-aria/PortalProvider'
import { createPortal } from 'react-dom'
import { HistoryContext, useRecentMessages } from './toast-history.js'
import { feedbackIcon } from './feedback-icon.js'

export interface ToastOptions {
  /** Reusing an id replaces the visible message and restarts its timer. */
  id?: string
  title: string
  description?: string
  tone?: keyof typeof feedbackIcon | 'loading'
  /** Milliseconds. Zero keeps the notification until closed. Loading never expires. */
  timeout?: number
  priority?: 'low' | 'high'
  action?: { label: string; onPress: () => void }
  onClose?: () => void
}

export interface ToastApi {
  add: (message: ToastOptions) => string
  update: (id: string, changes: Partial<Omit<ToastOptions, 'id'>>) => void
  close: (id?: string) => void
  /** Keep the original result or rejection; update the same notification in place. */
  promise: <T>(promise: Promise<T>, messages: {
    loading: string
    success: string | ((value: T) => string)
    error: string | ((error: unknown) => string)
  }) => Promise<T>
}

export interface ToastProviderProps {
  children: ReactNode
  /** Default 5000 ms, or zero for persistent messages. */
  timeout?: number
  /** Optional hard cap. By default the expanded list shows every unexpired message. */
  limit?: number
  /** Lifetime in milliseconds of read-only records. No history by default. */
  historyDuration?: number
  /** An optional count cap for consumers with a fixed-size history. */
  historyLimit?: number
  label?: string
  closeLabel?: string
}

export interface ToastButtonProps {
  children: ReactNode
  onPress: () => void
  'aria-expanded'?: boolean
  'aria-label'?: string
}
type Skin = { Control: ComponentType<ToastButtonProps>; surface?: ReactNode }
type ToastData = Pick<ToastOptions, 'action'>
const ToastContext = /* @__PURE__ */ createContext<ToastApi | null>(null)

export function useToast() {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast and useGlassToast require a ToastProvider or GlassToastProvider.')
  return api
}

function ToastScope({ children, historyLimit, historyDuration = 0, label = '通知', closeLabel = '关闭通知', Control, surface }: ToastProviderProps & Skin) {
  const { toasts, add, update, close, promise } = Toast.useToastManager<ToastData>()
  const records = useRecentMessages(toasts, historyLimit, historyDuration)
  const region = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const contact = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const active = toasts.filter(toast => !toast.limited && toast.transitionStatus !== 'ending')
  const multiple = active.length > 1
  const expanded = multiple && open
  useEffect(() => {
    if (!multiple) setOpen(false)
    if (!expanded || !region.current) return
    const node = region.current
    const outside = (event: Event) => {
      if (!event.composedPath().includes(node)) setOpen(false)
    }
    const doc = node.ownerDocument
    doc.addEventListener('pointerdown', outside, true)
    doc.addEventListener('focusin', outside, true)
    return () => {
      doc.removeEventListener('pointerdown', outside, true)
      doc.removeEventListener('focusin', outside, true)
    }
  }, [multiple, expanded])
  const { getContainer } = useUNSAFE_PortalContext()
  // Subscribe here only. Adding or measuring a message must not invalidate every trigger.
  const api = useMemo<ToastApi>(() => ({
    add({ id, title, description, tone = 'info', timeout, action, priority, onClose }) {
      return add({ id, title, description, type: tone, timeout, data: { action }, priority, onClose })
    },
    update(id, changes) {
      const { tone, action, ...rest } = changes
      update(id, { ...rest, ...(tone && { type: tone }), ...('action' in changes && { data: { action } }) })
    },
    close,
    promise(task, { loading, success, error }) {
      // Base UI interprets bare strings as descriptions. Every state needs
      // its own accessible title, including the initial pending message.
      return promise(task, {
        loading: { title: loading },
        success: value => ({ title: typeof success === 'function' ? success(value) : success }),
        error: reason => ({ title: typeof error === 'function' ? error(reason) : error }),
      })
    },
  }), [add, update, close, promise])
  const container = getContainer?.()
  const front = active[0]
  const toggle = () => {
    if (!multiple) return
    if (region.current) region.current.scrollTop = 0
    setOpen(previous => !previous)
  }
  const viewport = <Toast.Viewport ref={region} aria-label={label} className="eu-toast-region"
    data-eu-open={expanded || undefined} data-stack={multiple || undefined}
    onFocus={event => {
      if (multiple && event.target === event.currentTarget) setOpen(true)
    }}
    onKeyDownCapture={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation()
        event.preventDefault()
        front.ref?.current?.focus({ preventScroll: true })
        toggle()
      }
    }}
    data-eu-toast-skin={surface ? 'glass' : 'default'}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
      event.stopPropagation()
      if (event.target === event.currentTarget && front) close(front.id)
    }}>
    {toasts.map(toast => {
      const { id, data, type, transitionStatus } = toast
      const tone = type === 'error' ? 'danger' : type as ToastOptions['tone']
      const Icon = tone === 'loading' ? LoaderCircle : feedbackIcon[tone ?? 'info']
      const action = data?.action
      const dismiss = () => close(id)
      const behind = id !== front?.id && transitionStatus !== 'ending'
      const folded = behind && !expanded
      return <Toast.Root key={id} toast={toast} swipeDirection={['left', 'right']}
        className="eu-toast" data-tone={tone} inert={toast.limited || transitionStatus === 'ending' || folded}
        data-behind={behind || undefined}
        data-folded={folded ? (id === active[1]?.id || id === active[2]?.id ? 'peek' : 'hidden') : undefined}
        onKeyDown={event => {
          if (event.target === event.currentTarget && multiple && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            toggle()
          }
        }}
        onPointerMove={event => {
          const start = contact.current
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) start.moved = true
        }}
        onClick={event => {
          if (event.target instanceof Element && event.target.closest('button')) return
          if (!contact.current?.moved && transitionStatus !== 'ending' && id === front?.id) toggle()
        }}
        onMouseEnter={() => {
          // Updating the timeout explicitly resets this timer while the viewport
          // keeps all timers paused until hover and keyboard focus have left.
          if (tone !== 'loading' && toast.timeout !== 0) update(id, { timeout: toast.timeout })
        }}
        onPointerDown={event => {
          // Opt out of swipe capture, not the whole press. Base UI still
          // pauses expiry while a finger scrolls through a tall stack.
          contact.current = { x: event.clientX, y: event.clientY, moved: false }
          const viewport = region.current
          event.currentTarget.toggleAttribute('data-base-ui-swipe-ignore',
            event.pointerType === 'touch' && !!viewport && viewport.scrollHeight > viewport.clientHeight)
        }}>
        {surface}
        <div className="eu-toast-content">
          <div className="eu-toast-layout">
            <Icon key={tone} size={18} aria-hidden="true" data-eu-icon-entry={tone} />
            <div className="eu-toast-message">
              <div className="eu-toast-copy">
                <Toast.Title className="eu-toast-title" />
                {toast.description && <Toast.Description className="eu-toast-description" />}
              </div>
              {action && <Control onPress={() => { dismiss(); action.onPress() }}>{action.label}</Control>}
              {multiple && id === front?.id && <Control aria-expanded={expanded}
                aria-label={expanded ? '折叠通知' : '展开通知'} onPress={toggle}>
                <ChevronDown size={16} className="eu-toast-chevron" aria-hidden="true" />
              </Control>}
            </div>
            <Control aria-label={closeLabel} onPress={dismiss}>
              <X data-eu-icon-action="dismiss" size={16} aria-hidden="true" />
            </Control>
          </div>
        </div>
      </Toast.Root>
    })}
  </Toast.Viewport>
  // Base UI renders its assertive announcer and focus guards as siblings of
  // the viewport. Keep the whole group accessible while a modal is active.
  const layer = <div data-react-aria-top-layer="" style={{ display: 'contents' }}>{viewport}</div>
  return <ToastContext.Provider value={api}>
    <HistoryContext.Provider value={records}>{children}</HistoryContext.Provider>
    {container ? createPortal(layer, container) : !getContainer && layer}
  </ToastContext.Provider>
}

export function ToastHost({ timeout, limit = Infinity, ...props }: ToastProviderProps & Skin) {
  return <Toast.Provider timeout={timeout} limit={Math.max(1, Math.floor(limit))}>
    <ToastScope {...props} />
  </Toast.Provider>
}
