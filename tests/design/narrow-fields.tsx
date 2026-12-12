import { useRef, useState } from 'react'
import { ComboBox, FocusSearch, Input, Label, ListBox, TextArea, TextField } from '../../src/index.js'
import { GlassFocusSearch, GlassSelect, GlassTheme } from '../../src/glass/index.js'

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
