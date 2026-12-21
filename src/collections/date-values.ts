import { useMemo } from 'react'
import { isRTL } from 'react-aria-components/I18nProvider'
import { createCalendar, DateFormatter, parseDate, toCalendar, type CalendarDate, type CalendarIdentifier } from '@internationalized/date'
import type { CalendarProps } from './dates.js'

// Only four-digit, positive Gregorian years round trip through a date field.
const firstDay = /* @__PURE__ */ parseDate('0001-01-01')
const lastDay = /* @__PURE__ */ parseDate('9999-12-31')

// Some engines render an older month on the Julian side of the Gregorian
// cutover while the date field uses proleptic arithmetic. A value can
// survive conversion but still label the wrong cell in those engines.
function roundTrips(date: CalendarDate, local: CalendarDate) {
  if (local.compare(date)) return false
  if (date.year > 1582) return true
  const day = new DateFormatter('en-US', {
    calendar: local.calendar.identifier, day: 'numeric', timeZone: 'UTC',
  }).formatToParts(date.toDate('UTC')).find(part => part.type === 'day')
  return Number(day?.value) === local.day
}

export function useDateValues(locale: string, {
  value, defaultValue, minValue, maxValue, isDateUnavailable, isReadOnly, isDisabled, onChange,
}: Omit<CalendarProps, 'label'>) {
  const calendar = useMemo(() => {
    const id = new DateFormatter(locale).resolvedOptions().calendar
    return id === 'gregory' || id === 'iso8601' ? null : createCalendar(id as CalendarIdentifier)
  }, [locale])

  const dates = useMemo(() => ({
    value: value == null ? value : parseDate(value),
    defaultValue: defaultValue == null ? defaultValue : parseDate(defaultValue),
  }), [value, defaultValue])

  // React Aria aligns each bound to the first day of its own month.
  // Supplying a Gregorian bound to a non-Gregorian grid can silently
  // replace the whole month with the Gregorian month at that edge.
  const range = useMemo(() => {
    const min = minValue ? parseDate(minValue) : firstDay
    const max = maxValue ? parseDate(maxValue) : lastDay
    const original = { minValue: min, maxValue: max }
    if (!calendar) return { original, local: original }
    const start = toCalendar(min, calendar)
    const end = toCalendar(max, calendar)
    const exactStart = roundTrips(min, start)
    const exactEnd = roundTrips(max, end)
    // Built-in civil limits may exceed a local era. Keep those limits
    // intact without forcing every date in the locale to Gregorian.
    const local = (minValue && !exactStart) || (maxValue && !exactEnd) ? null :
      { minValue: exactStart ? start : min, maxValue: exactEnd ? end : max }
    return { original, local }
  }, [calendar, minValue, maxValue])

  // Fall back only for unsupported calendars and dates that cannot
  // round trip. Preserve the language and numbering system.
  const { displayLocale, limits } = useMemo(() => {
    const active = dates.value === undefined ? dates.defaultValue : dates.value
    if (!calendar) return { displayLocale: locale, limits: range.original }
    if (range.local && calendar.identifier !== 'gregory' && (!active || roundTrips(active, toCalendar(active, calendar)))) {
      return { displayLocale: locale, limits: range.local }
    }
    return {
      displayLocale: new Intl.Locale(locale, { calendar: 'gregory' }).toString(),
      limits: range.original,
    }
  }, [calendar, dates, locale, range])

  // React Aria maps arrow keys using the locale, even when the host
  // document lays out its own content in the opposite direction.
  const dir = useMemo(() => isRTL(displayLocale) ? 'rtl' : 'ltr', [displayLocale])
  return {
    displayLocale, dir,
    fields: {
      ...dates, ...limits, isDisabled, isReadOnly,
      isDateUnavailable: isDateUnavailable ? (date: { toString(): string }) => isDateUnavailable(date.toString()) : undefined,
      onChange: (date: { toString(): string } | null) => onChange?.(date?.toString() ?? null),
    },
  }
}
