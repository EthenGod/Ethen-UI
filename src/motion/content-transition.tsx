'use client'

/*! Adapted from Motion Primitives transition-panel.tsx, MIT, Copyright (c) 2024 ibelick.
 * Upstream revision 120f64f6ca60348e251f929e9c81f11ccbe45eda; see SOURCES.md. */
import { Component, useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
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

type Layer = Pick<ContentTransitionProps, 'stateKey' | 'children'>
type Discard = (key: Layer['stateKey']) => void

function Panel({ children, stateKey, present, discard }: Layer & {present: boolean; discard: Discard}) {
  const host = useRef<HTMLDivElement>(null)
  const owner = useId()
  useLayoutEffect(() => {
    if (present) return
    // A host stylesheet may disable transitions or remove the CSS entirely.
    const fallback = setTimeout(() => discard(stateKey), 220)
    return () => clearTimeout(fallback)
  }, [present, stateKey, discard])
  return (
    <div ref={host} inert={!present} aria-hidden={present ? undefined : true}
      onTransitionEnd={event => {
        if (!present && event.currentTarget === event.target && event.propertyName === 'opacity') discard(stateKey)
      }}>
      <PanelFields host={host} owner={owner} present={present}>{children}</PanelFields>
    </div>
  )
}

/** Mount the next panel immediately and retain each departing keyed subtree
 * until its own exit ends. Reversing a transition reuses the live form fields. */
export function ContentTransition({ stateKey, children, className }: ContentTransitionProps) {
  const reduced = useReducedMotionPreference()
  const [layers, setLayers] = useState<Layer[]>([{stateKey, children}])
  const live = layers[layers.length - 1]
  if (reduced && layers.length > 1) setLayers([{stateKey, children}])
  else if (!Object.is(live.stateKey, stateKey) || !Object.is(live.children, children)) {
    const others = reduced ? [] : layers.filter(layer => !Object.is(layer.stateKey, stateKey))
    setLayers([...others, {stateKey, children}])
  }
  const discard = useCallback<Discard>(key => {
    setLayers(prev => prev.filter((layer, i) => !Object.is(layer.stateKey, key) || i === prev.length - 1))
  }, [])
  return (
    <div className={['eu-content-transition', className].filter(Boolean).join(' ')}
      data-switching={layers.length > 1 || undefined}>
      {layers.map(layer => <Panel key={typeof layer.stateKey + String(layer.stateKey)}
        {...layer} present={layer === live} discard={discard} />)}
    </div>
  )
}
