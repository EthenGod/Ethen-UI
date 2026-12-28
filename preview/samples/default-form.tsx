import { Maximize2 } from '../../src/vendor/icons/index.js'
import { Button, Field, SelectField, Spinner } from '../../src/index.js'
import { formats, type CoverFormProps } from './model.js'

const previewIcon = { width: 'max(16px, 1rem)', height: 'max(16px, 1rem)', margin: 0 }

export function CoverForm({ title, format, buttonState, onTitleChange, onFormatChange, onPreview }: CoverFormProps) {
  const error = title.trim() ? undefined : '请输入封面标题'
  const pending = buttonState === 'pending'
  return <form className="eu-proof-fields" onSubmit={event => {
    event.preventDefault()
    if (!error && buttonState === 'ready') onPreview()
  }}>
    <Field label="封面标题" value={title} onValueChange={onTitleChange}
      inputProps={{ maxLength: 40 }} error={error} />
    <SelectField label="封面画幅" items={formats} value={format}
      onValueChange={value => { if (value) onFormatChange(value) }} />
    <Button type="submit" variant="primary" aria-haspopup="dialog" isPending={pending}
      isDisabled={Boolean(error) || buttonState === 'disabled'}>
      {pending ? '准备预览' : '预览封面'}
      {pending
        ? <Spinner size="sm" color="current" style={previewIcon} aria-hidden="true" />
        : <Maximize2 size={16} style={previewIcon} data-eu-icon-action="expand" aria-hidden="true" />}
    </Button>
  </form>
}
