import { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Theme, Calendar, DatePicker } from '@ethengod/ui'
import { GlassTheme, GlassCalendar, GlassDatePicker } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const picker = params.get('kind') === 'picker'
const Frame = glass ? GlassTheme : Theme
const Field = glass ? GlassDatePicker : DatePicker
const Month = glass ? GlassCalendar : Calendar
const stats = {
  durations: [] as number[],
  changes: [] as [string, string | null][],
  openings: [] as [string, boolean][],
}

function Editor() {
  const [draft, setDraft] = useState('')
  const start = useRef(0)
  useLayoutEffect(() => {
    if (draft) stats.durations.push(performance.now() - start.current)
  }, [draft])
  const props = {
    label: '日期', locale: 'zh-CN', value: '2026-04-16', minValue: '2026-01-01', maxValue: '2026-12-31',
    onChange: (date: string | null) => stats.changes.push([draft, date]),
  }
  return <Frame mode="dark">
    <input aria-label="草稿" value={draft} onChange={event => {
      start.current = performance.now()
      setDraft(event.currentTarget.value)
    }} />
    {picker ? <Field {...props} onOpenChange={open => stats.openings.push([draft, open])} /> : <Month {...props} />}
  </Frame>
}

Object.assign(window, { stats })
createRoot(document.getElementById('root')!).render(<Editor />)
