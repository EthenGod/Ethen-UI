import { useState } from 'react'
import { ComboBox, Input, Label, ListBox, Select, SelectField } from '../../src/index.js'

const albums = Array.from({ length: 24 }, (_, i) => ({
  id: String(i), label: '影集 ' + (i + 1), isDisabled: i === 1,
}))

export function AlbumSelect({ compound, editable }: { compound: boolean, editable: boolean }) {
  const [value, setValue] = useState<string | null>(editable ? null : '0')
  const list = <ListBox items={albums}>{item =>
    <ListBox.Item id={item.id} textValue={item.label}>{item.label}</ListBox.Item>}
  </ListBox>
  return <form style={{ margin: 12, width: 206 }} onSubmit={event => event.preventDefault()}>
    {editable ? (
      <ComboBox name="album" value={value} onChange={key => setValue(key == null ? null : String(key))}
        defaultItems={albums} disabledKeys={['1']}>
        <Label>归档到</Label>
        <ComboBox.InputGroup>
          <Input />
          <ComboBox.Trigger aria-label="选择影集" />
        </ComboBox.InputGroup>
        <ComboBox.Popover>{list}</ComboBox.Popover>
      </ComboBox>
    ) : compound ? (
      <Select value={value} name="album" onChange={key => setValue(key == null ? null : String(key))} disabledKeys={['1']}>
        <Label>归档到</Label>
        <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
        <Select.Popover>{list}</Select.Popover>
      </Select>
    ) : (
      <SelectField label="归档到" name="album" value={value} items={albums} onValueChange={setValue} />
    )}
    <output>{value}</output>
    <button type="submit" style={{ display: 'block', marginBlockStart: 18, width: '100%' }}>保存</button>
  </form>
}
