'use client'

import { memo, useContext, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { endOfMonth, endOfYear, startOfMonth, startOfYear, toCalendar, toCalendarDate, type CalendarDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { I18nProvider, useLocale } from 'react-aria-components/I18nProvider'
import { Calendar as AriaCalendar, CalendarStateContext, CalendarCell, CalendarGrid, Button } from 'react-aria-components/Calendar'
import { DatePicker as AriaPicker, DateInput, DateSegment, FieldError, Group, Label, Text } from 'react-aria-components/DatePicker'
import { Dialog } from 'react-aria-components/Dialog'
import { DateFieldStateContext, type DateSegmentProps } from 'react-aria-components/DateField'
import { useWheelStep } from '../lib/wheel-step.js'
import { useStaticMotion } from '../lib/theme-motion.js'
import { useDateValues } from './date-values.js'
import { useDateDigits } from './date-digits.js'
import { MonthTitle } from './month-title.js'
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

function useMonthFocus(selected: number, disabled: boolean) {
  const choices = useRef<HTMLDivElement>(null)
  const enter = useRef(false)
  const previous = useRef<{ button: HTMLButtonElement, index: number } | null>(null)

  // Deliberately refresh the ref each commit. Its cleanup runs before a
  // focused arrow is disabled or a leap month disappears from the grid.
  function watch(button: HTMLButtonElement | null) {
    if (!button) return
    return () => {
      if (!button.matches(':focus')) return
      const index = Array.from(choices.current?.querySelectorAll('button') ?? []).indexOf(button)
      previous.current = { button, index }
    }
  }

  useLayoutEffect(() => {
    const grid = choices.current
    const prior = previous.current
    previous.current = null
    const entering = enter.current
    enter.current = false
    if (!grid || disabled) return
    if (!entering) {
      if (!prior || (prior.button.isConnected && !prior.button.disabled)) return
      const active = (grid.getRootNode() as Document | ShadowRoot).activeElement
      if (active && active !== prior.button && active !== grid.ownerDocument.body) return
    }
    const buttons = Array.from(grid.querySelectorAll('button'))
    const index = prior && prior.index >= 0 ? prior.index : selected
    const enabled = (button: HTMLButtonElement) => !button.disabled
    const target = buttons.slice(Math.max(0, index)).find(enabled) ?? buttons.reverse().find(enabled)
    target?.focus({ preventScroll: true })
  })
  return { choices, watch, enter }
}

function Month() {
  const state = useContext(CalendarStateContext)!
  const { locale, direction } = useLocale()
  const start = state.visibleRange.start
  // Browsing years does not change the field or move the day grid until a month is chosen.
  const [browsed, setYear] = useState<CalendarDate | null>(null)
  // A controlled range can change while the year grid is visible. Never
  // leave keyboard users in a year containing twelve disabled buttons.
  const first = browsed && startOfYear(browsed)
  const last = browsed && endOfYear(browsed)
  const year = !browsed ? null
    : browsed.calendar.identifier !== start.calendar.identifier ? start
    : first && state.maxValue && first.compare(state.maxValue) > 0 ? toCalendar(toCalendarDate(state.maxValue), start.calendar)
    : last && state.minValue && last.compare(state.minValue) < 0 ? toCalendar(toCalendarDate(state.minValue), start.calendar)
    : browsed
  useLayoutEffect(() => { if (year !== browsed) setYear(year) }, [year, browsed])
  const yearStart = year === browsed ? first : year && startOfYear(year)
  const view = year ?? start
  const previous = useRef(view)
  const lastYear = useRef(year)
  const yearSlides = useRef<Animation[]>([])
  const reduced = useStaticMotion()
  const header = useRef<HTMLElement>(null)
  const { choices, watch, enter } = useMonthFocus(start.month - (yearStart?.month ?? 1), state.isDisabled)
  const choosing = !!year
  const formatter = useMemo(() => new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: choosing ? undefined : 'long', timeZone: 'UTC',
  }), [locale, choosing])
  const parts = useMemo(() => formatter.formatToParts(view.toDate('UTC')), [formatter, view])
  const title = parts.map(part => part.value).join('')
  const selected = state.value?.toString()
  const travel = useMonthTravel(title, selected, reduced, state.isDisabled, state.minValue?.toString(), state.maxValue?.toString())
  const zh = locale.startsWith('zh')
  const outside = (first: CalendarDate, last: CalendarDate) =>
    !!((state.minValue && last.compare(state.minValue) < 0) || (state.maxValue && first.compare(state.maxValue) > 0))
  function page(step: number) {
    if (state.isDisabled) return null
    if (!yearStart) {
      if (step < 0 ? state.isPreviousVisibleRangeInvalid() : state.isNextVisibleRangeInvalid()) return null
      return () => step < 0 ? state.focusPreviousPage() : state.focusNextPage()
    }
    const next = startOfYear(yearStart.add({ years: step }))
    if (next.compare(yearStart) === 0 || outside(next, endOfYear(next))) return null
    return () => setYear(next)
  }
  const titleButton = useWheelStep<HTMLButtonElement>(page)
  function back() {
    const active = choices.current?.querySelectorAll('button')[start.month - (yearStart?.month ?? 1)]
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
    const calendar = header.current?.parentElement
    if (!calendar) return
    // The first fade, a page turn and a level change must never compete.
    // Set the owner before any reveal or day motion measures the new grid.
    if (!!year !== !!lastYear.current) calendar.dataset.paging = 'level'
    else if (sign) calendar.dataset.paging = year ? 'year' : 'month'
    if (sign) calendar.style.setProperty('--eu-month-step', String(sign))
  }, [view, year])
  const reveal = useMonthReveal(header, choosing, selected, reduced)
  useDayMotion(header, selected, title, reduced)
  // The same months remain visible across years. Keep their nodes, so
  // reversing mid-page can continue both position and selection opacity.
  useLayoutEffect(() => {
    const prior = lastYear.current
    lastYear.current = year
    const grid = choices.current
    const labels = grid?.querySelectorAll('span')
    const interrupted = yearSlides.current.some(slide => slide.playState === 'running' || slide.playState === 'paused')
    const from = interrupted && labels?.length && !reduced ? getComputedStyle(labels[0]).translate : 'none'
    for (const slide of yearSlides.current) slide.cancel()
    yearSlides.current = []
    if (!year || !prior || !grid?.animate || !labels || reduced) return
    const step = Math.sign(year.compare(prior)) * (direction === 'rtl' ? -1 : 1)
    if (!step) return
    yearSlides.current = Array.from(labels, label => label.animate([
      { translate: from }, { translate: -step * 7 + 'px', offset: .42 }, { translate: '0px' },
    ], { duration: 215, easing: 'ease-in-out' }))
  }, [year, direction, reduced])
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
      {year ? <button type="button" ref={watch} disabled={!prev} aria-label={zh ? '上一年' : 'Previous year'} onClick={prev ?? undefined}>
        <ChevronLeft aria-hidden="true" size={16} />
      </button> : <Button slot="previous"><ChevronLeft aria-hidden="true" size={16} /></Button>}
      <button type="button" ref={titleButton} className="eu-month-title" aria-expanded={choosing} disabled={state.isDisabled}
        onClick={event => {
          if (year) return back()
          // Keyboard and assistive activations have no pointer click count.
          enter.current = event.detail === 0
          reveal()
          setYear(start)
        }}>
        <MonthTitle title={title} parts={parts} choosing={choosing} reduced={reduced} />
      </button>
      {year ? <button type="button" ref={watch} disabled={!next} aria-label={zh ? '下一年' : 'Next year'} onClick={next ?? undefined}>
        <ChevronRight aria-hidden="true" size={16} />
      </button> : <Button slot="next"><ChevronRight aria-hidden="true" size={16} /></Button>}
    </header>
    {yearStart && <div className="eu-month-options" role="group" aria-label={title} ref={choices} onKeyDown={navigate}>
      {/* Setting a month within an era can repeat its first or last month.
          Walk the calendar instead, including years split across two eras. */}
      {Array.from({ length: yearStart.calendar.getMonthsInYear(yearStart) - yearStart.month + 1 }, (_, i) => {
        const month = startOfMonth(yearStart.add({ months: i }))
        return <button type="button" ref={watch} key={i} disabled={state.isDisabled || outside(month, endOfMonth(month))}
          aria-pressed={month.compare(start) === 0} onClick={event => {
            const button = event.currentTarget
            travel.choose(button, () => {
              reveal(button)
              const day = Math.min(state.focusedDate.day, endOfMonth(month).day)
              const target = month.add({ days: Math.max(0, day - month.day) })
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
  const { displayLocale, dir, fields } = useDateValues(locale, props)
  return <I18nProvider locale={displayLocale}>
    <AriaCalendar {...fields} dir={dir} aria-label={label} className={'eu-calendar ' + className}>
      <Month />
    </AriaCalendar>
  </I18nProvider>
}

export function DatePicker({ label, locale = 'zh-CN', className = '', name, description, error,
  isRequired, isOpen, onOpenChange, ...props }: DatePickerProps) {
  const outsideTouch = useRef(false)
  const { displayLocale, dir, fields } = useDateValues(locale, props)
  return <I18nProvider locale={displayLocale}>
    <AriaPicker {...fields} className={'eu-date-picker ' + className} granularity="day"
      name={name} isRequired={isRequired} isInvalid={error ? true : undefined} isOpen={isOpen} onOpenChange={onOpenChange}>
      <Label>{label}</Label>
      <Group dir={dir} className="eu-date-control" onPointerDownCapture={event => {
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
        <Dialog className="eu-date-dialog"><AriaCalendar dir={dir} className="eu-calendar"><Month /></AriaCalendar></Dialog>
      </CollectionPopup>
    </AriaPicker>
  </I18nProvider>
}
