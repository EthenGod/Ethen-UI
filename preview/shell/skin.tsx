import { createContext, useContext, type ComponentPropsWithoutRef, type ComponentType, type ReactNode, type Ref } from 'react'
import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import type { ButtonProps as AriaButtonProps } from 'react-aria-components'
import { Button, Card, Modal, SearchInput, ToggleField } from '../../src/components/index.js'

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
export interface ShellSearchProps {
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
}
export interface ShellToggleProps { label: string; checked: boolean; onChange: (value: boolean) => void }
export interface ShellDialogProps {
  open: boolean
  onOpenChange: (value: boolean) => void
  title: string
  description?: string
  closeLabel: string
  children: ReactNode
}
export interface GallerySkin {
  Button: ComponentType<ShellButtonProps>
  Segmented: ComponentType<ShellSegmentedProps>
  Search: ComponentType<ShellSearchProps>
  Surface: ComponentType<ComponentPropsWithoutRef<'div'>>
  Toggle: ComponentType<ShellToggleProps>
  Dialog: ComponentType<ShellDialogProps>
}

function DefaultButton({ size = 'sm', variant = 'ghost', ...props }: ShellButtonProps) {
  return <Button {...props} size={size} variant={variant} />
}
function DefaultSegmented({ label, value, options, onChange, className = '' }: ShellSegmentedProps) {
  return <ToggleButtonGroup aria-label={label} selectionMode="single" disallowEmptySelection
    selectedKeys={new Set([value])} size="sm" className={'eu-suite-segmented ' + className}
    onSelectionChange={keys => { const next = [...keys][0]; if (next != null) onChange(String(next)) }}>
    {options.map(option => <ToggleButton key={option.value} id={option.value}>{option.icon}{option.label}</ToggleButton>)}
  </ToggleButtonGroup>
}
function DefaultSearch({ value, onChange, inputRef }: ShellSearchProps) {
  return <SearchInput ref={inputRef} className="eu-suite-search" label="搜索组件" placeholder="搜索组件…"
    clearLabel="清空组件搜索" value={value} onValueChange={onChange} />
}
function DefaultSurface({ children, ...props }: ComponentPropsWithoutRef<'div'>) { return <Card {...props}>{children}</Card> }
function DefaultToggle({ label, checked, onChange }: ShellToggleProps) {
  return <ToggleField label={label} isSelected={checked} onChange={onChange} />
}
function DefaultDialog({ open, onOpenChange, title, description, closeLabel, children }: ShellDialogProps) {
  return <Modal.Backdrop isOpen={open} onOpenChange={onOpenChange}>
    <Modal.Container><Modal.Dialog className="eu-suite-inspector">
      <Modal.CloseTrigger aria-label={closeLabel} />
      <Modal.Header>{description && <span className="eu-suite-dialog-kicker">{description}</span>}<Modal.Heading>{title}</Modal.Heading></Modal.Header>
      <Modal.Body>{children}</Modal.Body>
    </Modal.Dialog></Modal.Container>
  </Modal.Backdrop>
}

const defaultSkin: GallerySkin = { Button: DefaultButton, Segmented: DefaultSegmented, Search: DefaultSearch, Surface: DefaultSurface, Toggle: DefaultToggle, Dialog: DefaultDialog }
export const GallerySkinContext = createContext<GallerySkin>(defaultSkin)

export function ShellButton(props: ShellButtonProps) { const { Button } = useContext(GallerySkinContext); return <Button {...props} /> }
export function ShellSegmented(props: ShellSegmentedProps) { const { Segmented } = useContext(GallerySkinContext); return <Segmented {...props} /> }
export function ShellSearch(props: ShellSearchProps) { const { Search } = useContext(GallerySkinContext); return <Search {...props} /> }
export function ShellSurface(props: ComponentPropsWithoutRef<'div'>) { const { Surface } = useContext(GallerySkinContext); return <Surface {...props} /> }
export function ShellToggle(props: ShellToggleProps) { const { Toggle } = useContext(GallerySkinContext); return <Toggle {...props} /> }
export function ShellDialog(props: ShellDialogProps) { const { Dialog } = useContext(GallerySkinContext); return <Dialog {...props} /> }
