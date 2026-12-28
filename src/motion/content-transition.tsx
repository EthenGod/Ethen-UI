'use client'

/*! Adapted from Motion Primitives transition-panel.tsx, MIT, Copyright (c) 2024 ibelick.
 * Upstream revision 120f64f6ca60348e251f929e9c81f11ccbe45eda; see SOURCES.md. */
import { Component, forwardRef, useId, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { mergeRefs } from '../lib/react-tools.js'
import { AnimatePresence, motion, useIsPresent } from '../vendor/motion/index.js'
import { useReducedMotionPreference } from './provider.js'

export interface ContentTransitionProps {
  stateKey: string | number
  children: ReactNode
  className?: string
}

type PanelFieldsProps = {
  host: RefObject<HTMLDivElement | null>
  present: boolean
  owner: string
  children: ReactNode
}
type Association = { field: HTMLElement; form: string | null; radio?: { input: HTMLInputElement; name: string; checked: boolean } }

// inert prevents interaction, but old controls can still block validation,
// win implicit submission or appear in FormData. A disabled fieldset would
// leave the first submit button in place and swallow Enter on the new panel.
class PanelFields extends Component<PanelFieldsProps> {
  private saved: Association[] | null = null

  getSnapshotBeforeUpdate(previous: PanelFieldsProps) {
    const panel = this.props.host.current
    if (!panel || !previous.present || this.props.present) return null
    const fields: Association[] = []
    // Capture the radio first. Inserting its replacement can uncheck it
    // before layout effects run, even when the old panel will be reused.
    for (const field of panel.querySelectorAll<HTMLElement>('input,select,textarea,button,output,fieldset,object')) {
      const input = field.localName === 'input' ? field as HTMLInputElement : null
      const radio = input?.type === 'radio' ? { input, name: input.name, checked: input.checked } : undefined
      // Even outside a form, two radios with the same name share a group.
      if (!radio?.name && !('form' in field && field.form)) continue
      fields.push({ field, form: field.getAttribute('form'), radio })
    }
    return fields
  }

  componentDidUpdate(_previous: PanelFieldsProps, _state: unknown, leaving: Association[] | null) {
    if (leaving) {
      this.saved = leaving
      for (const { field, radio } of leaving) {
        if (radio?.name) field.removeAttribute('name')
        // Use an unassigned, non-empty ID. Firefox does not restore the
        // parent association after removing an empty form attribute.
        field.setAttribute('form', this.props.owner)
        if (radio) radio.input.checked = radio.checked
      }
    } else if (this.props.present && this.saved) {
      for (const { field, form, radio } of this.saved) {
        if (field.getAttribute('form') === this.props.owner) {
          if (form === null) field.removeAttribute('form')
          else field.setAttribute('form', form)
        }
        if (radio?.name && !field.hasAttribute('name')) field.setAttribute('name', radio.name)
      }
      this.saved = null
    }
  }

  render() { return this.props.children }
}

const Panel = /* @__PURE__ */ forwardRef<HTMLDivElement, { children: ReactNode }>(function Panel({ children }, ref) {
  const present = useIsPresent()
  const reduced = useReducedMotionPreference()
  const host = useRef<HTMLDivElement>(null)
  const attach = useMemo(() => ref ? mergeRefs(host, ref) : host, [ref])
  const owner = useId()
  // Keep the live subtree mounted when preferences change. An outgoing
  // panel can also receive that change halfway through its exit.
  if (reduced && !present) return null
  return (
    <motion.div ref={attach} inert={!present} aria-hidden={present ? undefined : true}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      style={reduced ? { opacity: 1, y: 0 } : undefined}
      animate={reduced ? undefined : { opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: reduced ? 0 : 0.18, ease: 'easeOut' }}>
      <PanelFields host={host} owner={owner} present={present}>{children}</PanelFields>
    </motion.div>
  )
})

/** The latest state mounts immediately; an exiting state cannot receive input. */
export function ContentTransition({ stateKey, children, className }: ContentTransitionProps) {
  return (
    <div className={['eu-content-transition', className].filter(Boolean).join(' ')}>
      <AnimatePresence initial={false} mode="popLayout">
        <Panel key={stateKey}>{children}</Panel>
      </AnimatePresence>
    </div>
  )
}
