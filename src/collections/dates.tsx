'use client'

import { useContext, useLayoutEffect, useRef } from 'react'
import { parseDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { I18nProvider } from 'react-aria-components/I18nProvider'
import { Calendar as AriaCalendar, CalendarStateContext, CalendarCell, CalendarGrid, Heading, Button } from 'react-aria-components/Calendar'
import { DatePicker as AriaPicker, DateInput, DateSegment, FieldError, Group, Label, Text } from 'react-aria-components/DatePicker'
import { Dialog } from 'react-aria-components/Dialog'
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

function Month() {
  const start = useContext(CalendarStateContext)!.visibleRange.start
  const previous = useRef(start)
  const header = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const direction = Math.sign(start.compare(previous.current))
    previous.current = start
    if (direction) header.current?.parentElement?.style.setProperty('--eu-month-step', String(direction))
  }, [start])
  return <>
    <header ref={header} className="eu-month-header">
      <Button slot="previous"><ChevronLeft aria-hidden="true" size={16} /></Button>
      <Heading key={start.toString()} />
      <Button slot="next"><ChevronRight aria-hidden="true" size={16} /></Button>
    </header>
    <CalendarGrid className="eu-month-grid" weekdayStyle="narrow">
      {date => <CalendarCell className="eu-day" date={date}>
        {({ formattedDate }) => <span key={date.toString()}>{formattedDate}</span>}
      </CalendarCell>}
    </CalendarGrid>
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
  return <I18nProvider locale={locale}>
    <AriaPicker {...dateProps(props)} className={'eu-date-picker ' + className} granularity="day"
      name={name} isRequired={isRequired} isInvalid={error ? true : undefined} isOpen={isOpen} onOpenChange={onOpenChange}>
      <Label>{label}</Label>
      <Group className="eu-date-control">
        <DateInput className="eu-date-input">{part => <DateSegment className="eu-date-part" segment={part} />}</DateInput>
        <Button className="eu-date-open"><span aria-hidden="true"><CalendarDays size={17} /></span></Button>
      </Group>
      {description && <Text slot="description">{description}</Text>}
      <FieldError>{error}</FieldError>
      <CollectionPopup>
        <Dialog className="eu-date-dialog"><AriaCalendar className="eu-calendar"><Month /></AriaCalendar></Dialog>
      </CollectionPopup>
    </AriaPicker>
  </I18nProvider>
}
