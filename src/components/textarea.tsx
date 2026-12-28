'use client'

import { TextArea as HeroTextArea, type TextAreaProps } from '@heroui/react/textarea'
import { TextAreaContext } from 'react-aria-components/TextArea'
import { useSlottedContext } from 'react-aria-components/slots'
import { useTextAreaMeter, type CounterMode } from './textarea-meter.js'
import { TextAreaFrame, type ResizeMode } from './textarea-frame.js'

type Props = TextAreaProps & {
  /** Advisory counter. Native maxLength, when set, remains a hard limit. */
  characterLimit?: number
  counterMode?: CounterMode
  resize?: ResizeMode
}

function TextAreaRoot({ characterLimit, counterMode, resize, ...props }: Props) {
  const field = useSlottedContext(TextAreaContext, props.slot)
  const { ref, local, description, meter } = useTextAreaMeter({
    value: props.value ?? field?.value,
    defaultValue: props.defaultValue ?? field?.defaultValue,
    counterMode,
    maxLength: characterLimit ?? props.maxLength ?? field?.maxLength,
    ref: props.ref,
    'aria-describedby': [field?.['aria-describedby'], props['aria-describedby']].filter(Boolean).join(' ') || undefined,
  })
  return <>
    <TextAreaFrame resize={resize} input={local} value={props.value ?? field?.value}>
      <HeroTextArea {...props} ref={ref} aria-describedby={description} />
    </TextAreaFrame>
    {meter}
  </>
}

export const TextArea = /* @__PURE__ */ (() => {
  const Root = Object.assign(TextAreaRoot, { displayName: HeroTextArea.displayName })
  return Object.assign(Root, { Root })
})()
export type TextArea = { Props: Props; RootProps: Props }
