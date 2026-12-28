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
        : <svg className="eu-icon eu-icon-maximize-2" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" style={previewIcon} data-eu-icon-action="expand" aria-hidden="true"><path d="M13.4 4.4h6.2v6.2"/><path d="M19.3 4.7l-5.9 5.9"/><path d="M4.4 13.4v6.2h6.2"/><path d="M4.7 19.3l5.9-5.9"/></svg>}
    </Button>
  </form>
}
