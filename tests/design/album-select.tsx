import { useState } from 'react'
import { Label, ListBox, Select, SelectField } from '../../src/index.js'

const albums = Array.from({ length: 24 }, (_, i) => ({
  id: String(i), label: '影集 ' + (i + 1), isDisabled: i === 1,
}))

export function AlbumSelect({ compound }: { compound: boolean }) {
  const [value, setValue] = useState<string | null>('0')
  return <form style={{ margin: 12, width: 206 }} onSubmit={event => event.preventDefault()}>
    {compound ? (
      <Select value={value} name="album" onChange={key => setValue(key == null ? null : String(key))} disabledKeys={['1']}>
        <Label>归档到</Label>
        <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
        <Select.Popover>
          <ListBox items={albums}>{item =>
            <ListBox.Item id={item.id} textValue={item.label}>{item.label}</ListBox.Item>}
          </ListBox>
        </Select.Popover>
      </Select>
    ) : (
      <SelectField label="归档到" name="album" value={value} items={albums} onValueChange={setValue} />
    )}
    <output>{value}</output>
    <button type="submit" style={{ display: 'block', marginBlockStart: 18, width: '100%' }}>保存</button>
  </form>
}
