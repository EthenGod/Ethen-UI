'use client'

import { TextArea as HeroTextArea, type TextAreaProps } from '@heroui/react/textarea'
import { TextAreaContext } from 'react-aria-components/TextArea'
import { useSlottedContext } from 'react-aria-components/slots'
import { useTextAreaMeter } from './textarea-meter.js'

function TextAreaRoot(props: TextAreaProps) {
  const field = useSlottedContext(TextAreaContext, props.slot)
  const { ref, description, meter } = useTextAreaMeter({
    value: props.value ?? field?.value,
    defaultValue: props.defaultValue ?? field?.defaultValue,
    maxLength: props.maxLength ?? field?.maxLength,
    ref: props.ref,
    'aria-describedby': [field?.['aria-describedby'], props['aria-describedby']].filter(Boolean).join(' ') || undefined,
  })
  return <>
    <HeroTextArea {...props} ref={ref} aria-describedby={description} />
    {meter}
  </>
}

export const TextArea: typeof HeroTextArea = /* @__PURE__ */ (() => {
  const Root = Object.assign(TextAreaRoot, { displayName: HeroTextArea.displayName })
  return Object.assign(Root, { Root })
})()
export type TextArea = import('@heroui/react/textarea').TextArea
