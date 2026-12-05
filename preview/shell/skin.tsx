import { createContext, useContext, type ComponentPropsWithRef, type ComponentType, type CSSProperties, type ReactNode, type Ref } from 'react'
import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import type { ButtonProps as AriaButtonProps } from 'react-aria-components'
import { Button, Card, DialogPanel, FocusSearch, SpotlightSearch, ToggleField } from '../../src/components/index.js'

export interface ShellButtonProps extends Omit<AriaButtonProps, 'children' | 'className'> {
  children?: ReactNode
  className?: string
  title?: string
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md'
  isIconOnly?: boolean
  ref?: Ref<HTMLButtonElement>
}
export interface ShellSegmentedProps {
  label: string
  value: string
  options: ReadonlyArray<{ value: string; label: string; icon?: ReactNode }>
  onChange: (value: string) => void
  className?: string
}
export interface ShellToggleProps { label: string; checked: boolean; onChange: (value: boolean) => void }
export interface ShellDialogProps {
  open: boolean
  onOpenChange: (value: boolean) => void
  title: string
  description?: string
  closeLabel: string
  children: ReactNode
  variant?: 'dialog' | 'sheet'
  actions?: ReactNode
  className?: string
}
export interface ShellDownloadProps { href: string; children: ReactNode }
export interface GallerySkin {
  Button: ComponentType<ShellButtonProps>
  Download: ComponentType<ShellDownloadProps>
  Segmented: ComponentType<ShellSegmentedProps>
  FocusSearch: typeof FocusSearch
  SpotlightSearch: typeof SpotlightSearch
  Surface: ComponentType<ComponentPropsWithRef<'div'>>
  Toggle: ComponentType<ShellToggleProps>
  Dialog: ComponentType<ShellDialogProps>
}

function DefaultButton({ size = 'sm', variant = 'ghost', ...props }: ShellButtonProps) {
  return <Button {...props} size={size} variant={variant} />
}
function DefaultSegmented({ label, value, options, onChange, className = '' }: ShellSegmentedProps) {
  const selected = options.findIndex(option => option.value === value)
  return <ToggleButtonGroup aria-label={label} selectionMode="single" disallowEmptySelection
    selectedKeys={new Set([value])} size="sm" className={'eu-suite-segmented ' + className}
    data-has-selection={selected >= 0 || undefined}
    style={{ '--eu-segment-index': selected, '--eu-segment-count': options.length } as CSSProperties}
    onSelectionChange={keys => { const next = [...keys][0]; if (next != null) onChange(String(next)) }}>
    {options.map(option => <ToggleButton key={option.value} id={option.value}>{option.icon}{option.label}</ToggleButton>)}
  </ToggleButtonGroup>
}
function DefaultSurface({ children, ...props }: ComponentPropsWithRef<'div'>) { return <Card {...props}>{children}</Card> }
function DefaultToggle({ label, checked, onChange }: ShellToggleProps) {
  return <ToggleField label={label} isSelected={checked} onChange={onChange} />
}
function DefaultDialog({ className = 'eu-suite-inspector', actions, ...props }: ShellDialogProps) {
  return <DialogPanel {...props} className={className}
    actions={actions && <><Button slot="close" variant="secondary">取消</Button>{actions}</>} />
}

function DefaultDownload({ href, children }: ShellDownloadProps) {
  return <a className="button button--primary button--md eu-suite-download" href={href} download>{children}</a>
}

const defaultSkin: GallerySkin = { Button: DefaultButton, Download: DefaultDownload, Segmented: DefaultSegmented, FocusSearch, SpotlightSearch, Surface: DefaultSurface, Toggle: DefaultToggle, Dialog: DefaultDialog }
export const GallerySkinContext = createContext<GallerySkin>(defaultSkin)

export function ShellButton(props: ShellButtonProps) { const { Button } = useContext(GallerySkinContext); return <Button {...props} /> }
export function ShellDownload(props: ShellDownloadProps) { const { Download } = useContext(GallerySkinContext); return <Download {...props} /> }
export function ShellSegmented(props: ShellSegmentedProps) { const { Segmented } = useContext(GallerySkinContext); return <Segmented {...props} /> }
export function ShellSurface(props: ComponentPropsWithRef<'div'>) { const { Surface } = useContext(GallerySkinContext); return <Surface {...props} /> }
export function ShellToggle(props: ShellToggleProps) { const { Toggle } = useContext(GallerySkinContext); return <Toggle {...props} /> }
export function ShellDialog(props: ShellDialogProps) { const { Dialog } = useContext(GallerySkinContext); return <Dialog {...props} /> }
