'use client'

import { digitIndent } from '../lib/digit-alignment.js'
import { memo, useContext, useMemo, useState } from 'react'
import { DateFormatter, endOfMonth, fromDate, getLocalTimeZone, isSameDay, toCalendarDate, today, ZonedDateTime,
  type CalendarDate } from '@internationalized/date'
import { useLocale } from 'react-aria-components/I18nProvider'
import { Calendar, CalendarContext, CalendarStateContext, CalendarCell, CalendarGrid,
  type CalendarCellProps, type CalendarProps } from 'react-aria-components/Calendar'
import { useContextProps } from 'react-aria-components/slots'

// A date-only calendar confirms even the already selected day. The base
// ZonedDateTime.set returns its own identity then, suppressing onChange.
class GridSelection extends ZonedDateTime {
  override set(...args: Parameters<ZonedDateTime['set']>): ZonedDateTime {
    const next = super.set(...args)
    return next === this ? next.copy() : next
  }
}

// React Aria also formats the selection for a live announcement. For a
// skipped date only, use today's fixed offset inside the calendar. Keep
// both the field and the public callback in civil dates.
function displayDate(date: CalendarDate | null) {
  if (!date) return null
  const zone = getLocalTimeZone()
  if (zone === 'UTC' || isSameDay(fromDate(date.toDate(zone), zone), date)) return date
  const offset = Math.round(new Date().getTimezoneOffset() / 60)
  const fixed = offset ? 'Etc/GMT' + (offset > 0 ? '+' : '') + offset : 'UTC'
  return new GridSelection(date.calendar, date.era, date.year, date.month, date.day, fixed, -offset * 3600000)
}

export function CivilCalendar(props: CalendarProps<CalendarDate>) {
  // Resolve the picker slot once so its value, focus and selection
  // callbacks are preserved without merging handlers a second time.
  const [{ value, defaultValue, onChange, ...other }, ref] = useContextProps(props, null, CalendarContext)
  const [local, setLocal] = useState(defaultValue ?? null)
  const date = value === undefined ? local : value
  const display = useMemo(() => displayDate(date), [date])
  // Selection and navigation are independent until a different value
  // arrives from the field. Resolve the tab stop in that same render,
  // before the old focused cell can restore itself during a locale change.
  const [focus, setFocus] = useState(() => ({
    source: date, day: date ?? other.defaultFocusedValue ?? today(getLocalTimeZone()),
  }))
  const changed = date && focus.source ? !isSameDay(date, focus.source) : date !== focus.source
  if (changed) {
    setFocus({ source: date, day: date ?? focus.day })
  }
  return <Calendar<CalendarDate | ZonedDateTime> {...other} ref={ref} slot={null} value={display}
    focusedValue={focus.day} onFocusChange={day => {
      if (day.compare(focus.day)) setFocus({ source: date, day })
      other.onFocusChange?.(day)
    }} onChange={next => {
      const civil = toCalendarDate(next)
      if (value === undefined) setLocal(civil)
      onChange?.(civil)
    }} />
}

// Civil dates still exist when a zone jumps over a local midnight by an
// entire day. React Aria formats that cell from the next local midnight.
// Only inspect individual dates in a month with a date-line jump.
function skippedDay(start: CalendarDate, end: CalendarDate, zone: string, locale: string) {
  if (zone === 'UTC') return
  const before = start.subtract({ days: 1 }), after = end.add({ days: 1 })
  const duration = +after.toDate(zone) - +before.toDate(zone)
  if (duration >= (after.compare(before) - .5) * 86400000) return
  for (let i = 0; i <= end.compare(start); i++) {
    const date = start.add({ days: i })
    const native = date.toDate(zone)
    if (isSameDay(fromDate(native, zone), date)) continue
    const civil = date.toDate('UTC')
    const day = new DateFormatter(locale, { day: 'numeric', timeZone: 'UTC', calendar: date.calendar.identifier })
      .formatToParts(civil).find(part => part.type === 'day')?.value
    const label = (timeZone: string, value: Date) => new DateFormatter(locale,
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(value)
    const wrong = label(zone, native), right = label('UTC', civil)
    // Preserve localized selection, state and boundary announcements.
    const render: CalendarCellProps['render'] = props =>
      <div {...props} aria-label={props['aria-label']?.replace(wrong, right)} />
    return { date, day, render }
  }
}

// Year paging changes only the month buttons. Keep the mounted grid for
// the reveal, and let CalendarGrid subscribe to date and locale changes.
export const Days = /* @__PURE__ */ memo(function Days() {
  const { locale } = useLocale()
  const { visibleRange: { start }, timeZone } = useContext(CalendarStateContext)!
  const gap = useMemo(() => skippedDay(start, endOfMonth(start), timeZone, locale), [start, timeZone, locale])
  return <CalendarGrid className="eu-month-grid" weekdayStyle="narrow">
    {date => {
      const correction = gap && isSameDay(date, gap.date) ? gap : undefined
      return <CalendarCell className="eu-day" date={date} render={correction?.render}>
        {({ formattedDate }) => {
          const day = correction?.day ?? formattedDate
          return <span key={date.toString()} style={digitIndent(day)}>{day}</span>
        }}
      </CalendarCell>
    }}
  </CalendarGrid>
})
