import { GlassField, GlassSelect } from '../../src/glass/index.js'
import { ShellToggle } from '../shell/skin.js'
import { sizes, spacings, type ReadingFieldsProps } from './reading.js'

export default function GlassReadingFields({ settings, update, layout }: ReadingFieldsProps) {
  if (layout) return <fieldset className="eu-reading-glass-fields"><legend className="eu-suite-sr">行距与图注</legend>
    <GlassSelect label="正文行距" value={settings.spacing} onChange={e => update({ spacing: e.currentTarget.value })}>
      {spacings.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </GlassSelect>
    <ShellToggle label="显示图片署名" checked={settings.caption} onChange={caption => update({ caption })} />
  </fieldset>
  return <fieldset className="eu-reading-glass-fields">
    <legend>阅读排版</legend>
    <GlassField label="文档标题" required maxLength={64} value={settings.title} onChange={e => update({ title: e.currentTarget.value })}
      error={settings.title.trim() ? undefined : '填写标题后即可打开阅读预览。'} />
    <GlassSelect label="正文字号" value={settings.size} onChange={e => update({ size: e.currentTarget.value })}>
      {sizes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </GlassSelect>
  </fieldset>
}
