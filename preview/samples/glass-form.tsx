import { GlassButton, GlassField, GlassSelect } from '../../src/glass/index.js'
import { formats, type CoverFormProps } from './model.js'

export function CoverForm({ title, format, buttonState, onTitleChange, onFormatChange, onPreview }: CoverFormProps) {
  const error = title.trim() ? undefined : '请输入封面标题'
  const pending = buttonState === 'pending'
  return <form className="eu-proof-fields" onSubmit={event => {
    event.preventDefault()
    if (!error && buttonState === 'ready') onPreview()
  }}>
    <GlassField label="封面标题" value={title} maxLength={40} error={error}
      onChange={event => onTitleChange(event.currentTarget.value)} />
    <GlassSelect label="封面画幅" value={format}
      onChange={event => onFormatChange(event.currentTarget.value)}>
      {formats.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </GlassSelect>
    <GlassButton type="submit" variant="outline" aria-haspopup="dialog" pending={pending}
      isDisabled={Boolean(error) || buttonState === 'disabled'}>
      {pending ? <>准备预览<svg className="eu-icon eu-icon-loader-circle" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" data-eu-icon-state="pending" aria-hidden="true"><path d="M20.9 12.1a8.9 8.9 0 1 1-8.8-9" strokeWidth="2.4"/></svg></> : <>预览封面<svg className="eu-icon eu-icon-maximize-2" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" data-eu-icon-action="expand" aria-hidden="true"><path d="M13.4 4.4h6.2v6.2"/><path d="M19.3 4.7l-5.9 5.9"/><path d="M4.4 13.4v6.2h6.2"/><path d="M4.7 19.3l5.9-5.9"/></svg></>}
    </GlassButton>
  </form>
}
