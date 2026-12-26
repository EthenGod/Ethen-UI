'use client'

import type { ReactNode } from 'react'
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components/Tabs'
import { GlassSelection } from './glass.js'

export interface GlassTabsProps<Value extends string = string> {
  label: string
  items: ReadonlyArray<{ value: Value; label: string; content: ReactNode; disabled?: boolean }>
  value?: Value
  defaultValue?: Value
  onValueChange?: (value: Value) => void
  /** Manual activation moves focus first and commits with Enter or Space. */
  keyboardActivation?: 'automatic' | 'manual'
  /** Retain local panel state while inactive. Mounted form controls still submit. */
  keepMounted?: boolean
  className?: string
}

/** React Aria owns roving focus and panel presence. A single lens follows selection. */
export function GlassTabs<Value extends string>({ label, items, value, defaultValue, onValueChange,
  keyboardActivation, keepMounted, className }: GlassTabsProps<Value>) {
  return <Tabs className={['eu-glass-tabs', className].filter(Boolean).join(' ')}
    selectedKey={value} defaultSelectedKey={defaultValue ?? items.find(item => !item.disabled)?.value} keyboardActivation={keyboardActivation}
    onSelectionChange={key => onValueChange?.(key as Value)}>
    <TabList aria-label={label} className="dk-tab-list"
      render={props => <div {...props}><GlassSelection />{props.children}</div>}>
      {items.map(item => <Tab key={item.value} id={item.value} isDisabled={item.disabled} className="eu-glass-tab">
        <span className="eu-glass-segment-label" data-eu-label={item.label}><span>{item.label}</span></span>
      </Tab>)}
    </TabList>
    {items.map(item => <TabPanel key={item.value} id={item.value} className="eu-glass-tab-panel"
      shouldForceMount={keepMounted}>{item.content}</TabPanel>)}
  </Tabs>
}
