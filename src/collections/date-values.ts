import { useMemo } from 'react'
import { isRTL } from 'react-aria-components/I18nProvider'
import { createCalendar, DateFormatter, parseDate, toCalendar, type CalendarIdentifier } from '@internationalized/date'
import type { CalendarProps } from './dates.js'

// Only four-digit, positive Gregorian years round trip through a date field.
const firstDay = /* @__PURE__ */ parseDate('0001-01-01')
const lastDay = /* @__PURE__ */ parseDate('9999-12-31')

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
    minValue: minValue ? parseDate(minValue) : firstDay,
    maxValue: maxValue ? parseDate(maxValue) : lastDay,
  }), [value, defaultValue, minValue, maxValue])

  // Some locale calendars clamp out-of-era dates. Others are supported
  // by Intl but have no matching React Aria grid. Keep the user's language
  // and numbering system, and fall back only when the input cannot round trip.
  const displayLocale = useMemo(() => {
    if (!calendar) return locale
    const active = dates.value === undefined ? dates.defaultValue : dates.value
    const supported = calendar.identifier !== 'gregory' &&
      [active, minValue && dates.minValue, maxValue && dates.maxValue].every(date =>
        !date || toCalendar(date, calendar).compare(date) === 0)
    return supported ? locale : new Intl.Locale(locale, { calendar: 'gregory' }).toString()
  }, [calendar, dates, locale, minValue, maxValue])

  // React Aria maps arrow keys using the locale, even when the host
  // document lays out its own content in the opposite direction.
  const dir = useMemo(() => isRTL(displayLocale) ? 'rtl' : 'ltr', [displayLocale])
  return {
    displayLocale, dir,
    fields: {
      ...dates, isDisabled, isReadOnly,
      isDateUnavailable: isDateUnavailable ? (date: { toString(): string }) => isDateUnavailable(date.toString()) : undefined,
      onChange: (date: { toString(): string } | null) => onChange?.(date?.toString() ?? null),
    },
  }
}
