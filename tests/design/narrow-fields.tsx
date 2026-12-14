import { useRef, useState } from 'react'
import { Avatar, Button, Chip, ComboBox, Field, FocusSearch, Input, Label, ListBox, SelectField, TextArea, TextField, useTheme } from '../../src/index.js'
import { GlassField, GlassFocusSearch, GlassSelect, GlassTheme } from '../../src/glass/index.js'

const cities = ['香港', '上海', '杭州', '西安'].map(title => ({ id: title, title }))
const album = 'Album_Export_2026_December_Public_Shared_Gallery_Volume_6'

export function NarrowFields({ glass }: { glass: boolean }) {
  const [value, setValue] = useState('')
  const result = useRef<HTMLOutputElement>(null)
  const Search = glass ? GlassFocusSearch : FocusSearch
  const fields = <div data-narrow="" style={{ display: 'grid', gap: 12, width: 206, margin: 12 }}>
    <Search label="查找城市" value={value} onValueChange={setValue} matches={cities} resultsRef={value ? result : undefined} />
    {value && <output ref={result}>{value}影集</output>}
    {glass ? <GlassSelect label="影集"><option>{album}</option></GlassSelect> : <>
      <Input aria-label="影集" defaultValue={album} />
      <TextField><Label>备注</Label><TextArea /></TextField>
      <ComboBox>
        <Label>拍摄地</Label>
        <ComboBox.InputGroup><Input /><ComboBox.Trigger /></ComboBox.InputGroup>
        <ComboBox.Popover><ListBox>{cities.map(({ id, title }) =>
          <ListBox.Item key={id} id={id} textValue={title}>{title}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></ComboBox.Popover>
      </ComboBox>
    </>}
  </div>
  return glass ? <GlassTheme>{fields}</GlassTheme> : fields
}

export function AlbumReview() {
  const { resolvedMode } = useTheme()
  const [submitted, setSubmitted] = useState(false)
  const error = submitted ? '请填写本组审核人的姓名和所属团队，以便保留审核记录。' : undefined
  const pair = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }
  const items = Array.from({ length: 40 }, (_, i) => ({
    id: String(i), label: i === 37 ? '春日云海照片样张与需要复查的历史照片清单' : `影集 ${i + 1}`,
  }))
  return <div data-album-review="" className="eu-review-grid eu-review-frame" style={{ background: 'var(--eu-surface)' }}>
    <div className="eu-review-line">
      <Avatar size="sm" color="accent"><Avatar.Fallback>陈晓</Avatar.Fallback></Avatar>
      <Avatar color="success" variant="soft"><Avatar.Fallback>王安</Avatar.Fallback></Avatar>
      <Avatar size="lg" color="warning" variant="soft"><Avatar.Fallback>悦然</Avatar.Fallback></Avatar>
      <Chip color="success" variant="soft"><Chip.Label>已复核</Chip.Label></Chip>
      <Chip color="danger" variant="primary"><Chip.Label>未提交</Chip.Label></Chip>
      <Chip color="accent" size="sm" variant="secondary">
        <Chip.Label>VGN7_archive_shared_south_plate-33901012_SiteFamily-81001062026_UTC.tiff</Chip.Label>
      </Chip>
    </div>
    <div data-pair="default" style={pair}>
      <SelectField label="影集" items={items} defaultValue="0" />
      <Field label="审核人" error={error} />
    </div>
    <GlassTheme mode={resolvedMode}>
      <div data-pair="glass" style={pair}>
        <GlassSelect label="影集">{items.map(item => <option key={item.id}>{item.label}</option>)}</GlassSelect>
        <GlassField label="审核人" error={error} />
      </div>
    </GlassTheme>
    <Button onPress={() => setSubmitted(!submitted)}>{submitted ? '返回修改' : '复核'}</Button>
  </div>
}
