'use client'

import { memo, useContext, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { parseDate, endOfMonth, toCalendar, toCalendarDate, type CalendarDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { I18nProvider, useLocale } from 'react-aria-components/I18nProvider'
import { Calendar as AriaCalendar, CalendarStateContext, CalendarCell, CalendarGrid, Button } from 'react-aria-components/Calendar'
import { DatePicker as AriaPicker, DateInput, DateSegment, FieldError, Group, Label, Text } from 'react-aria-components/DatePicker'
import { Dialog } from 'react-aria-components/Dialog'
import { DateFieldStateContext, type DateSegmentProps } from 'react-aria-components/DateField'
import { useWheelStep } from '../lib/wheel-step.js'
import { ThemeMotionContext } from '../lib/theme-motion.js'
import { useDateDigits } from './date-digits.js'
import { useDayMotion } from './day-motion.js'
import { useMonthReveal, useMonthTravel } from './month-reveal.js'
import { CollectionPopup } from './popup.js'

export interface CalendarProps {
  label: string
  /** A civil date (YYYY-MM-DD), independent of time zone. Null clears a controlled field. */
  value?: string | null
  defaultValue?: string | null
  onChange?: (date: string | null) => void
  minValue?: string
  maxValue?: string
  isDateUnavailable?: (date: string) => boolean
  isDisabled?: boolean
  isReadOnly?: boolean
  locale?: string
  className?: string
}

export interface DatePickerProps extends CalendarProps {
  name?: string
  isRequired?: boolean
  description?: string
  error?: string
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

function dateProps({ value, defaultValue, onChange, minValue, maxValue, isDateUnavailable, isDisabled, isReadOnly }: Omit<CalendarProps, 'label'>) {
  return {
    value: value == null ? value : parseDate(value),
    defaultValue: defaultValue == null ? defaultValue : parseDate(defaultValue),
    minValue: minValue ? parseDate(minValue) : undefined,
    maxValue: maxValue ? parseDate(maxValue) : undefined,
    isDisabled, isReadOnly,
    isDateUnavailable: isDateUnavailable ? (date: { toString(): string }) => isDateUnavailable(date.toString()) : undefined,
    onChange: (date: { toString(): string } | null) => onChange?.(date?.toString() ?? null),
  }
}

function EditableDatePart({ segment }: Pick<DateSegmentProps, 'segment'>) {
  const field = useContext(DateFieldStateContext)!
  const ref = useWheelStep<HTMLSpanElement>(direction => {
    if (field.isDisabled || field.isReadOnly) return null
    // React Aria cycles the rendered segment value. Commit this step before
    // another wheel packet can read the same value in the same frame.
    return () => flushSync(() => direction < 0 ? field.increment(segment.type) : field.decrement(segment.type))
  }, 'continuous')
  const ink = useDateDigits(segment.isPlaceholder ? '' : segment.text)
  return <span className="eu-date-slot">
    <DateSegment className="eu-date-part" ref={ref} segment={segment} />
    <span className="eu-date-ink" ref={ink} aria-hidden="true" />
  </span>
}

// Year paging changes only the month buttons. Keep the mounted grid for
// the reveal, and let CalendarGrid subscribe to date and locale changes.
const Days = memo(function Days() {
  return <CalendarGrid className="eu-month-grid" weekdayStyle="narrow">
    {date => <CalendarCell className="eu-day" date={date}>
      {({ formattedDate }) => <span key={date.toString()}>{formattedDate}</span>}
    </CalendarCell>}
  </CalendarGrid>
})

function Month() {
  const state = useContext(CalendarStateContext)!
  const { locale, direction } = useLocale()
  const start = state.visibleRange.start
  // Browsing years does not change the field or move the day grid until a month is chosen.
  const [browsed, setYear] = useState<CalendarDate | null>(null)
  // A controlled range can change while the year grid is visible. Never
  // leave keyboard users in a year containing twelve disabled buttons.
  const first = browsed?.set({ month: 1, day: 1 })
  const last = browsed && endOfMonth(browsed.set({ month: browsed.calendar.getMonthsInYear(browsed) }))
  const year = !browsed ? null
    : first && state.maxValue && first.compare(state.maxValue) > 0 ? toCalendar(toCalendarDate(state.maxValue), start.calendar)
    : last && state.minValue && last.compare(state.minValue) < 0 ? toCalendar(toCalendarDate(state.minValue), start.calendar)
    : browsed
  useLayoutEffect(() => { if (year !== browsed) setYear(year) }, [year, browsed])
  const view = year ?? start
  const previous = useRef(view)
  const lastYear = useRef(year)
  const yearSlides = useRef<Animation[]>([])
  const reduced = useContext(ThemeMotionContext)
  const header = useRef<HTMLElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const focusMonth = useRef(false)
  const choosing = !!year
  const formatter = useMemo(() => new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: choosing ? undefined : 'long', timeZone: 'UTC',
  }), [locale, choosing])
  const parts = formatter.formatToParts(view.toDate('UTC'))
  const title = parts.map(part => part.value).join('')
  const selected = state.value?.toString()
  const reveal = useMonthReveal(header, choosing, selected)
  const travel = useMonthTravel(title, selected, state.isDisabled, state.minValue?.toString(), state.maxValue?.toString())
  useDayMotion(header, selected, title)
  const zh = locale.startsWith('zh')
  const outside = (first: CalendarDate, last: CalendarDate) =>
    !!((state.minValue && last.compare(state.minValue) < 0) || (state.maxValue && first.compare(state.maxValue) > 0))
  function page(step: number) {
    if (state.isDisabled) return null
    if (!year) {
      if (step < 0 ? state.isPreviousVisibleRangeInvalid() : state.isNextVisibleRangeInvalid()) return null
      return () => step < 0 ? state.focusPreviousPage() : state.focusNextPage()
    }
    const next = year.add({ years: step }).set({ month: 1, day: 1 })
    if (next.era !== year.era || next.year === year.year ||
      outside(next, endOfMonth(next.set({ month: next.calendar.getMonthsInYear(next) })))) return null
    return () => setYear(next)
  }
  const titleButton = useWheelStep<HTMLButtonElement>(page)
  function back() {
    const active = choices.current?.querySelectorAll('button')[start.month - 1]
    if (active) reveal(active)
    travel.cancel()
    setYear(null)
    titleButton.current?.focus({ preventScroll: true })
  }
  function cancel(event: KeyboardEvent) {
    if (!year || event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    back()
  }
  useLayoutEffect(() => {
    const sign = Math.sign(view.compare(previous.current))
    previous.current = view
    header.current?.parentElement?.style.setProperty('--eu-month-step', String(sign))
  }, [view])
  // The same months remain visible across years. Keep their nodes, so
  // reversing mid-page can continue both position and selection opacity.
  useLayoutEffect(() => {
    const prior = lastYear.current
    lastYear.current = year
    const grid = choices.current
    const labels = grid?.querySelectorAll('span')
    const from = labels?.length ? getComputedStyle(labels[0]).translate : 'none'
    for (const slide of yearSlides.current) slide.cancel()
    yearSlides.current = []
    if (!year || !prior || !grid?.animate || !labels || reduced ||
      window.matchMedia?.('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) return
    const step = Math.sign(year.compare(prior)) * (direction === 'rtl' ? -1 : 1)
    if (!step) return
    yearSlides.current = Array.from(labels, label => label.animate([
      { translate: from }, { translate: -step * 7 + 'px', offset: .42 }, { translate: '0px' },
    ], { duration: 215, easing: 'ease-in-out' }))
  }, [year, direction, reduced])
  // Entering the month level by keyboard keeps the next key on the displayed month.
  useLayoutEffect(() => {
    if (choosing && focusMonth.current) {
      choices.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({ preventScroll: true })
    }
  }, [choosing])
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') return cancel(event)
    if (event.key === 'Tab') return travel.cancel()
    const buttons = Array.from(choices.current!.querySelectorAll('button'))
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    const right = direction === 'rtl' ? -1 : 1
    const moves: Record<string, number> = { ArrowRight: right, ArrowLeft: -right, ArrowUp: -3, ArrowDown: 3 }
    const next = event.key === 'Home' ? buttons.find(b => !b.disabled)
      : event.key === 'End' ? buttons.reverse().find(b => !b.disabled)
      : buttons[index + moves[event.key]]
    if (!next && !(event.key in moves)) return
    event.preventDefault()
    event.stopPropagation()
    travel.cancel()
    next?.focus()
  }
  const monthName = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }), [locale])
  const prev = year && page(-1), next = year && page(1)
  return <>
    <header ref={header} className="eu-month-header" onKeyDown={cancel}>
      {year ? <button type="button" disabled={!prev} aria-label={zh ? '上一年' : 'Previous year'} onClick={prev ?? undefined}>
        <ChevronLeft aria-hidden="true" size={16} />
      </button> : <Button slot="previous"><ChevronLeft aria-hidden="true" size={16} /></Button>}
      <button type="button" ref={titleButton} className="eu-month-title" aria-expanded={choosing} disabled={state.isDisabled}
        onClick={event => {
          if (year) return back()
          // Keyboard and assistive activations have no pointer click count.
          focusMonth.current = event.detail === 0
          reveal()
          setYear(start)
        }}>
        <span>{parts.map(({ type, value }, i) => {
          // Keep the localized month suffix with its number during the lift.
          if (type === 'literal' && parts[i - 1]?.type === 'month') return null
          const suffix = type === 'month' && parts[i + 1]?.type === 'literal' ? parts[i + 1].value : ''
          return <span key={i} data-part={type}><span key={value}>{value}{suffix}</span></span>
        })}</span>
      </button>
      {year ? <button type="button" disabled={!next} aria-label={zh ? '下一年' : 'Next year'} onClick={next ?? undefined}>
        <ChevronRight aria-hidden="true" size={16} />
      </button> : <Button slot="next"><ChevronRight aria-hidden="true" size={16} /></Button>}
    </header>
    {year && <div className="eu-month-options" role="group" aria-label={title} ref={choices} onKeyDown={navigate}>
      {Array.from({ length: year.calendar.getMonthsInYear(year) }, (_, i) => {
        const month = year.set({ month: i + 1, day: 1 })
        return <button type="button" key={i} disabled={state.isDisabled || outside(month, endOfMonth(month))}
          aria-pressed={month.compare(start) === 0} onClick={event => {
            const button = event.currentTarget
            travel.choose(button, () => {
              reveal(button)
              const target = month.set({ day: state.focusedDate.day })
              state.setFocusedDate(state.minValue && target.compare(state.minValue) < 0 ? toCalendar(toCalendarDate(state.minValue), start.calendar) :
                state.maxValue && target.compare(state.maxValue) > 0 ? toCalendar(toCalendarDate(state.maxValue), start.calendar) : target)
              setYear(null)
              state.setFocused(true)
            })
          }}>
          <span>{monthName.format(month.toDate('UTC'))}</span>
        </button>
      })}
    </div>}
    <div className="eu-day-view" inert={choosing}>
      <Days />
    </div>
  </>
}

export function Calendar({ label, locale = 'zh-CN', className = '', ...props }: CalendarProps) {
  return <I18nProvider locale={locale}>
    <AriaCalendar {...dateProps(props)} aria-label={label} className={'eu-calendar ' + className}>
      <Month />
    </AriaCalendar>
  </I18nProvider>
}

export function DatePicker({ label, locale = 'zh-CN', className = '', name, description, error,
  isRequired, isOpen, onOpenChange, ...props }: DatePickerProps) {
  const outsideTouch = useRef(false)
  return <I18nProvider locale={locale}>
    <AriaPicker {...dateProps(props)} className={'eu-date-picker ' + className} granularity="day"
      name={name} isRequired={isRequired} isInvalid={error ? true : undefined} isOpen={isOpen} onOpenChange={onOpenChange}>
      <Label>{label}</Label>
      <Group className="eu-date-control" onPointerDownCapture={event => {
        // Touch adjustment can retarget a tap outside the border to a segment.
        // Only pointerdown still has the original contact coordinates.
        outsideTouch.current = false
        if (event.pointerType !== 'touch') return
        const box = event.currentTarget.getBoundingClientRect()
        const { clientX: x, clientY: y } = event
        if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return
        outsideTouch.current = true
        event.preventDefault()
        event.stopPropagation()
      }} onClickCapture={event => {
        if (outsideTouch.current && event.detail) {
          event.preventDefault()
          event.stopPropagation()
        }
        outsideTouch.current = false
      }}>
        <DateInput className="eu-date-input">{part => part.isEditable
          ? <EditableDatePart segment={part} />
          : <DateSegment className="eu-date-part" segment={part} />}</DateInput>
        <Button className="eu-date-open"><span aria-hidden="true"><CalendarDays size={18} /></span></Button>
      </Group>
      {description && <Text slot="description">{description}</Text>}
      <FieldError>{error}</FieldError>
      <CollectionPopup>
        <Dialog className="eu-date-dialog"><AriaCalendar className="eu-calendar"><Month /></AriaCalendar></Dialog>
      </CollectionPopup>
    </AriaPicker>
  </I18nProvider>
}
