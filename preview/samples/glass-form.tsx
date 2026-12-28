import { LoaderCircle, Maximize2 } from '../../src/vendor/icons/index.js'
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
      {pending ? <>准备预览<LoaderCircle size={16} data-eu-icon-state="pending" aria-hidden="true" /></> : <>预览封面<Maximize2 size={16} data-eu-icon-action="expand" aria-hidden="true" /></>}
    </GlassButton>
  </form>
}
