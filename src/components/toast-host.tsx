'use client'

import { Toast } from '@base-ui/react/toast'
import { LoaderCircle, X } from 'lucide-react'
import { createContext, useContext, useMemo, type ComponentType, type ReactNode } from 'react'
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
  /** Maximum visible at once. Older messages stay queued until closed or expired. */
  limit?: number
  /** Opt in to a bounded, in-memory list of completed messages. Default 0. */
  historyLimit?: number
  label?: string
  closeLabel?: string
}

export interface ToastButtonProps {
  children: ReactNode
  onPress: () => void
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

function ToastScope({ children, historyLimit = 0, label = '通知', closeLabel = '关闭通知', Control, surface }: ToastProviderProps & Skin) {
  const { toasts, add, update, close, promise } = Toast.useToastManager<ToastData>()
  const records = useRecentMessages(toasts, historyLimit)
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
  const front = toasts.find(toast => !toast.limited && toast.transitionStatus !== 'ending')
  const viewport = <Toast.Viewport aria-label={label} className="eu-toast-region"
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
      return <Toast.Root key={id} toast={toast} swipeDirection={['left', 'right']}
        className="eu-toast" data-tone={tone} inert={toast.limited || transitionStatus === 'ending'}
        data-behind={front && id !== front.id && transitionStatus !== 'ending' || undefined}
        onMouseEnter={() => {
          // Updating the timeout explicitly resets this timer while the viewport
          // keeps all timers paused until hover and keyboard focus have left.
          if (tone !== 'loading' && toast.timeout !== 0) update(id, { timeout: toast.timeout })
        }}
        onPointerDown={event => {
          // Base UI takes ownership of touchmove while swiping. Prefer native
          // vertical scrolling when a long message or a short screen needs it.
          const region = event.currentTarget.parentElement
          if (event.pointerType === 'touch' && event.target instanceof Element && !event.target.closest('button')) {
            event.currentTarget.focus({ preventScroll: true })
          }
          if (event.pointerType === 'touch' && region && region.scrollHeight > region.clientHeight) {
            event.preventBaseUIHandler()
          }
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

export function ToastHost({ timeout, limit = 3, ...props }: ToastProviderProps & Skin) {
  return <Toast.Provider timeout={timeout} limit={Math.max(1, Math.floor(limit))}>
    <ToastScope {...props} />
  </Toast.Provider>
}
