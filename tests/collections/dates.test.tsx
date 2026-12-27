import { useState } from 'react'
import { flushSync } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Calendar, DatePicker } from '../../src/index.js'
import { GlassCalendar, GlassDatePicker } from '../../src/glass/index.js'

for (const [name, Month, Picker] of [
  ['default', Calendar, DatePicker],
  ['glass', GlassCalendar, GlassDatePicker],
] as const) describe(name + ' dates', () => {
  it('follows a new external date without stealing focus or undoing page navigation', async () => {
    const choose = vi.fn()
    const view = (value: string | null) => <>
      <button>外部</button>
      <Month label="月历" value={value} onChange={choose} />
    </>
    const { container, rerender } = render(view('2026-12-19'))
    const external = screen.getByRole('button', { name: '外部' })
    const title = container.querySelector('.eu-month-title')!
    const focused = () => container.querySelector('.eu-day[tabindex="0"]')
    external.focus()
    rerender(view('2026-12-20'))
    expect(focused()).toHaveTextContent('20')
    rerender(view('2025-11-20'))
    expect(title).toHaveAccessibleName('2025年11月')
    expect(focused()).toHaveAttribute('data-selected')
    expect(external).toHaveFocus()
    await userEvent.click(container.querySelector<HTMLButtonElement>('.eu-month-header button')!)
    rerender(view('2025-11-20'))
    expect(title).toHaveAccessibleName('2025年10月')
    rerender(view(null))
    expect(title).toHaveAccessibleName('2025年10月')
    rerender(view('2024-02-29'))
    expect(title).toHaveAccessibleName('2024年2月')
    expect(focused()).toHaveTextContent('29')
    expect(choose).not.toHaveBeenCalled()
  })

  it('keeps the current level and updates its destination on an external change', async () => {
    const { container, rerender } = render(<Month label="月历" value="2026-12-18" />)
    const title = container.querySelector<HTMLButtonElement>('.eu-month-title')!
    await userEvent.click(title)
    rerender(<Month label="月历" value="2027-02-01" />)
    expect(title).toHaveAccessibleName('2027年')
    expect(screen.getByRole('button', { name: '2月' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(title)
    expect(title).toHaveAccessibleName('2027年2月')
    expect(container.querySelector('.eu-day[data-selected]')).toHaveTextContent('1')
  })

  it('applies discrete wheel steps to the latest month or year and releases at the bounds', async () => {
    const choose = vi.fn()
    const { container } = render(<Month label="月历" defaultValue="2024-11-15"
      minValue="2023-12-01" maxValue="2025-01-31" onChange={choose} />)
    const title = container.querySelector('.eu-month-title')!
    const burst = (deltaY: number) => {
      const accepted: boolean[] = []
      act(() => {
        for (let i = 0; i < 3; i++) {
          accepted.push(!title.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })))
        }
      })
      return accepted
    }
    expect(burst(100)).toEqual([true, true, false])
    expect(title).toHaveAccessibleName('2025年1月')
    await userEvent.setup().click(title)
    expect(burst(-100)).toEqual([true, true, false])
    expect(title).toHaveAccessibleName('2023年')
    expect(choose).not.toHaveBeenCalled()
  })

  it('respects unavailable dates and both bounds across leap day', async () => {
    const choose = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Month label="月历" defaultValue="2024-02-28" onChange={choose}
      minValue="2024-02-25" maxValue="2024-02-29" isDateUnavailable={date => date === '2024-02-27'} />)
    const days = Array.from(container.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])'))
    expect(days).toHaveLength(29)
    expect(days[23]).toHaveAttribute('data-disabled')
    expect(days[26]).toHaveAttribute('data-unavailable')
    await user.click(days[26])
    expect(choose).not.toHaveBeenCalled()
    await user.click(days[28])
    expect(choose).toHaveBeenCalledExactlyOnceWith('2024-02-29')
    expect(container.querySelector('.eu-month-header button:last-child')).toBeDisabled()
  })

  it('keeps the hidden day grid idle while paging years and refreshes it for the chosen month', () => {
    const unavailable = vi.fn((date: string) => date === '2027-02-03')
    const { container } = render(<Month label="月历" defaultValue="2026-01-19" isDateUnavailable={unavailable} />)
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    unavailable.mockClear()
    fireEvent.click(screen.getByRole('button', { name: '下一年' }))
    expect(unavailable).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '2月' }))
    expect(unavailable).toHaveBeenCalledWith('2027-02-03')
    expect(container.querySelector('.eu-day[data-unavailable]')).toHaveTextContent('3')
  })

  it('browses months without committing and limits the year view to the available range', async () => {
    const choose = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Month label="月历" defaultValue="2024-01-31" onChange={choose}
      minValue="2024-01-10" maxValue="2024-03-15" />)
    await user.click(screen.getByRole('button', { name: '2024年1月' }))
    expect(screen.getByRole('button', { name: '上一年' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '下一年' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '3月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '4月' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '2月' }))
    expect(choose).not.toHaveBeenCalled()
    const last = container.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])')[28]
    expect(last).toHaveTextContent('29')
    await user.click(last)
    expect(choose).toHaveBeenCalledExactlyOnceWith('2024-02-29')
  })

  it('disables the open month grid immediately and honors updated bounds when re-enabled', () => {
    const month = (disabled: boolean, max = '2026-12-31') =>
      <Month label="月历" defaultValue="2026-01-12" isDisabled={disabled} maxValue={max} />
    const { container, rerender } = render(month(false))
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    rerender(month(true))
    expect(container.querySelectorAll('.eu-month-options button:disabled')).toHaveLength(12)
    rerender(month(false, '2026-03-19'))
    expect(screen.getByRole('button', { name: '3月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '4月' })).toBeDisabled()
  })

  it('only exposes the active calendar level while browsing another year', () => {
    render(<Month label="月历" defaultValue="2026-12-18" />)
    const calendar = screen.getByRole('application')
    const nextPage = () => screen.queryAllByRole('button', { name: '下一页' })
    const dayControls = nextPage()
    expect(dayControls.length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '2026年12月' }))
    fireEvent.click(screen.getByRole('button', { name: '下一年' }))
    expect(calendar).toHaveAccessibleName('月历, 2027年')
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('heading', { name: /12月/ })).toBeNull()
    expect(nextPage()).toHaveLength(0)
    fireEvent.keyDown(screen.getByRole('button', { name: '2027年' }), { key: 'Escape' })
    expect(calendar).toHaveAccessibleName(/2026年12月/)
    expect(nextPage()).toHaveLength(dayControls.length)
  })

  it('keeps keyboard focus in range when a year arrow or month becomes disabled', async () => {
    const change = vi.fn()
    const view = (min: string, max: string) => <>
      <Month label="月历" defaultValue="2026-06-19" minValue={min} maxValue={max} onChange={change} />
      <button type="button">外部</button>
    </>
    const { rerender } = render(view('2025-10-01', '2027-03-31'))
    const button = (name: string) => screen.getByRole('button', { name })
    button('2026年6月').focus()
    await userEvent.keyboard('{Enter}')
    expect(button('6月')).toHaveFocus()
    button('下一年').focus()
    await userEvent.keyboard('{Enter}')
    expect(button('下一年')).toBeDisabled()
    expect(button('3月')).toHaveFocus()

    rerender(view('2026-05-08', '2026-07-22'))
    expect(button('5月')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(button('2026年6月')).toHaveFocus()
    await userEvent.keyboard('{Enter}{End}')
    expect(button('7月')).toHaveFocus()
    button('外部').focus()
    rerender(view('2026-06-01', '2026-06-30'))
    expect(button('外部')).toHaveFocus()
    expect(change).not.toHaveBeenCalled()
  })

  it('returns to the last available month when the focused leap month disappears', async () => {
    const fixture = (locale: string) => <Month label="月历" locale={locale} value="2024-02-29" />
    const { container, rerender } = render(fixture('he-IL-u-ca-hebrew'))
    container.querySelector<HTMLButtonElement>('.eu-month-title')!.focus()
    await userEvent.keyboard('{Enter}{End}')
    const months = container.querySelectorAll('.eu-month-options button')
    expect(months).toHaveLength(13)
    expect(months[12]).toHaveFocus()

    rerender(fixture('zh-CN'))
    expect(screen.getByRole('button', { name: '12月' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: '2024年2月' })).toHaveFocus()
  })

  it('keeps the month grid navigable when new bounds exclude the displayed year', () => {
    const fixture = (min?: string, max?: string) => <Month label="月历" defaultValue="2026-01-12"
      minValue={min} maxValue={max} />
    const { rerender, container } = render(fixture())
    fireEvent.click(screen.getByRole('button', { name: '2026年1月' }))
    fireEvent.click(screen.getByRole('button', { name: '下一年' }))
    rerender(fixture('2025-06-01', '2025-08-18'))
    expect(container.querySelector('.eu-month-title')).toHaveTextContent('2025年')
    expect(container.querySelectorAll('.eu-month-options button:enabled')).toHaveLength(3)
    rerender(fixture('2028-11-14', '2029-04-03'))
    expect(container.querySelector('.eu-month-title')).toHaveTextContent('2028年')
    expect(screen.getByRole('button', { name: '11月' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '10月' })).toBeDisabled()
  })

  it('does not cross into BC and return a different civil date from the first day', () => {
    const { container } = render(<Month label="日期" defaultValue="0001-01-01" />)
    const first = container.querySelector<HTMLElement>('.eu-day[data-selected]')!
    fireEvent.keyDown(first, { key: 'ArrowLeft' })
    expect(container.querySelector('.eu-day[data-selected]')).toBe(first)
    expect(container.querySelector('.eu-month-header button:first-child')).toBeDisabled()
  })

  it('keeps the supplied civil date when the local calendar would clamp its year', () => {
    const { container, rerender } = render(<form>
      <Picker label="日期" name="opening" locale="ja-JP-u-ca-japanese" value="1800-01-01" />
    </form>)
    const value = () => new FormData(container.querySelector('form')!).get('opening')
    expect(value()).toBe('1800-01-01')
    rerender(<form><Picker label="日期" name="opening" locale="th-TH" value="9999-12-31" /></form>)
    expect(value()).toBe('9999-12-31')
    rerender(<form><Picker key="new" label="日期" name="opening" locale="fa-IR" defaultValue="0001-01-01" /></form>)
    expect(value()).toBe('0001-01-01')
  })

  it('keeps month titles and cells on the same calendar, including after bound changes', () => {
    const month = (locale: string, maxValue?: string) =>
      <Month label="日期" locale={locale} value="2024-02-29" maxValue={maxValue} />
    const { container, rerender } = render(month('th-TH-u-ca-buddhist'))
    const title = () => container.querySelector('.eu-month-title')!.textContent
    expect(title()).toContain('2567')
    rerender(month('th-TH-u-ca-buddhist', '9999-12-31'))
    expect(title()).toContain('2024')
    rerender(month('zh-CN-u-ca-chinese'))
    expect(title()).toBe('2024年2月')
    expect(container.querySelector('.eu-day[data-selected]')).toHaveTextContent('29')
  })

  it('follows a new date when an open picker leaves the Gregorian fallback', () => {
    const change = vi.fn()
    const field = (date: string) => <Picker label="日期" locale="ja-JP-u-ca-japanese" value={date}
      isOpen onChange={change} />
    const { rerender } = render(field('1800-01-17'))
    expect(document.querySelector('.eu-day[tabindex="0"]')).toHaveTextContent(/^17$/)
    rerender(field('2019-05-01'))
    expect(document.querySelector('.eu-day[tabindex="0"][data-selected]')).toHaveTextContent(/^1$/)
    expect(change).not.toHaveBeenCalled()
  })

  it('keeps the field and selected cell in step before the Gregorian cutover', () => {
    const { container } = render(<form>
      <Picker locale="th-TH-u-ca-buddhist-nu-latn" label="วันที่" name="day" value="0001-01-01" isOpen />
    </form>)
    expect(new FormData(container.querySelector('form')!).get('day')).toBe('0001-01-01')
    expect(container.querySelector('.eu-date-part[data-type=day]')).toHaveAttribute('aria-valuenow', '1')
    expect(document.querySelector('.eu-day[data-selected]')).toHaveTextContent(/^1$/)
  })

  it('aligns a bounded month to the displayed calendar and emits Gregorian dates', () => {
    const choose = vi.fn()
    const { container } = render(<Month label="日期" locale="he-IL-u-ca-hebrew-nu-latn"
      value="2026-12-02" minValue="2026-12-02" onChange={choose} />)
    const available = container.querySelectorAll('.eu-day:not([data-disabled],[data-outside-month])')
    expect(container.querySelector('.eu-day[data-selected]')).toHaveTextContent(/^22$/)
    expect(available).toHaveLength(9)
    fireEvent.click(available[8])
    expect(choose).toHaveBeenCalledWith('2026-12-10')
  })

  it('uses the calendar month containing the maximum inside a date picker', () => {
    const { container } = render(<form><Picker label="日期" name="opening" locale="he-IL-u-ca-hebrew-nu-latn"
      value="2026-12-27" maxValue="2026-12-27" isOpen /></form>)
    expect(document.querySelector('.eu-day[data-selected]')).toHaveTextContent(/^17$/)
    expect(document.querySelectorAll('.eu-day:not([data-disabled],[data-outside-month])')).toHaveLength(17)
    expect(new FormData(container.querySelector('form')!).get('opening')).toBe('2026-12-27')
  })

  it('keeps every month reachable when the Japanese era changes in May', () => {
    const { container } = render(<Month label="日付" locale="ja-JP-u-ca-japanese" defaultValue="2019-05-19" />)
    const title = container.querySelector<HTMLButtonElement>('.eu-month-title')!
    fireEvent.click(title)
    const buttons = container.querySelectorAll<HTMLButtonElement>('.eu-month-options button')
    expect(Array.from(buttons, button => button.textContent)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1 + '月'))
    expect(Array.from(buttons).filter(button => button.getAttribute('aria-pressed') === 'true')).toEqual([buttons[4]])
    fireEvent.click(buttons[3])
    expect(title).toHaveTextContent('4月')
    expect(container.querySelector('.eu-day[data-selected]')).toBeNull()
    fireEvent.click(title)
    const next = container.querySelector('.eu-month-header button:last-child')!
    expect(next).toBeEnabled()
    fireEvent.click(next)
    expect(title).toHaveTextContent('令和2年')
  })

  it('prevents navigation beyond the latest four-digit civil year', () => {
    const { container } = render(<Month label="日期" locale="en-US" defaultValue="9999-12-31" />)
    const last = container.querySelector<HTMLElement>('.eu-day[data-selected]')!
    expect(last).toHaveTextContent('31')
    fireEvent.keyDown(last, { key: 'ArrowRight' })
    expect(container.querySelector('.eu-day[data-selected]')).toBe(last)
    expect(container.querySelector('.eu-month-header button:last-child')).toBeDisabled()
  })

  it('matches the grid and editing direction to the calendar locale inside an opposite-direction host', () => {
    const fixture = (locale: string, dir: string) => <div dir={dir}>
      <Month label="日历" locale={locale} value="2026-05-13" />
      <Picker label="日期" locale={locale} value="2026-05-13" />
    </div>
    const { container, rerender } = render(fixture('ar-EG', 'ltr'))
    for (const [locale, host, calendar] of [['ar-EG', 'ltr', 'rtl'], ['zh-CN', 'rtl', 'ltr']]) {
      rerender(fixture(locale, host))
      expect(container.querySelector('.eu-calendar')).toHaveAttribute('dir', calendar)
      expect(container.querySelector('.eu-date-control')).toHaveAttribute('dir', calendar)
      fireEvent.click(container.querySelector('.eu-month-title')!)
      const months = container.querySelectorAll('.eu-month-options button')
      fireEvent.keyDown(months[4], { key: 'ArrowRight' })
      expect(months[calendar === 'rtl' ? 3 : 5]).toHaveFocus()
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    }
  })

  it('keeps the open month grid in the active calendar when the locale changes', () => {
    const month = (locale: string) => <Month label="日期" locale={locale} value="2024-02-29" />
    const { container, rerender } = render(month('th-TH-u-ca-buddhist'))
    const title = container.querySelector<HTMLButtonElement>('.eu-month-title')!
    fireEvent.click(title)
    expect(title).toHaveTextContent('2567')
    rerender(month('zh-CN'))
    expect(title).toHaveTextContent('2024年')
    expect(container.querySelectorAll('.eu-month-options [aria-pressed=true]')).toHaveLength(1)
    fireEvent.click(container.querySelector('.eu-month-options button')!)
    expect(title).toHaveTextContent('2024年1月')
  })

  it('honors new calendar listeners and availability without resetting the view', async () => {
    const user = userEvent.setup()
    const old = vi.fn(), current = vi.fn()
    const date = '2026-04-16'
    const { container, rerender } = render(<Month label="日期" value={date} onChange={old} />)
    const day = (n: number) => container.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])')[n - 1]
    const target = day(17)
    rerender(<Month label="日期" value={date} onChange={current} />)
    await user.click(target)
    expect(old).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith('2026-04-17')
    rerender(<Month label="日期" value={date} onChange={current} isDateUnavailable={d => d === '2026-04-17'} />)
    expect(day(17)).toHaveAttribute('data-unavailable')
    await user.click(day(17))
    expect(current).toHaveBeenCalledTimes(1)
  })

  it('keeps editing focus while replacing both picker callbacks', async () => {
    const user = userEvent.setup()
    const old = vi.fn(), current = vi.fn(), open = vi.fn()
    const props = { label: '日期', value: '2026-04-16' }
    const { container, rerender } = render(<Picker {...props} onChange={old} onOpenChange={old} />)
    const day = container.querySelector<HTMLElement>('.eu-date-part[data-type=day]')!
    day.focus()
    rerender(<Picker {...props} onChange={current} onOpenChange={open} />)
    expect(day).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    await user.click(container.querySelector<HTMLButtonElement>('.eu-date-open')!)
    expect(old).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith('2026-04-17')
    expect(open).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('closes a disabled picker once and preserves its value when re-enabled', async () => {
    const user = userEvent.setup()
    const change = vi.fn(), visibility = vi.fn()
    const field = (isDisabled: boolean) => <form>
      <Picker label="日期" name="day" defaultValue="2026-04-16" isDisabled={isDisabled}
        onChange={change} onOpenChange={visibility} />
    </form>
    const { container, rerender } = render(field(false))
    const trigger = container.querySelector<HTMLButtonElement>('.eu-date-open')!
    const value = () => new FormData(container.querySelector('form')!).get('day')
    await user.click(trigger)
    await screen.findByRole('dialog')
    rerender(field(true))
    expect(trigger).toBeDisabled()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(value()).toBeNull()
    rerender(field(false))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(visibility.mock.calls).toEqual([[true], [false]])
    expect(change).not.toHaveBeenCalled()
    expect(value()).toBe('2026-04-16')
  })

  it.each([false, true])('notifies once if choosing also disables the controlled picker (sync %s)', async sync => {
    const user = userEvent.setup()
    const visibility = vi.fn()
    function Host() {
      const [disabled, disable] = useState(false)
      return <Picker label="日期" defaultValue="2026-04-16" isDisabled={disabled} isOpen
        onOpenChange={visibility} onChange={() => sync ? flushSync(() => disable(true)) : disable(true)} />
    }
    render(<Host />)
    const dialog = await screen.findByRole('dialog')
    await user.click(dialog.querySelectorAll<HTMLElement>('.eu-day:not([data-outside-month])')[16])
    expect(visibility).toHaveBeenCalledExactlyOnceWith(false)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('waits for an enabled trigger before honoring a controlled open request', async () => {
    const visibility = vi.fn()
    const field = (enabled: boolean, open = true) => <Picker label="日期" isDisabled={!enabled}
      isOpen={open} onOpenChange={visibility} />
    const view = render(field(false))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(visibility).not.toHaveBeenCalled()
    view.rerender(field(true))
    await screen.findByRole('dialog')
    view.rerender(field(false))
    view.rerender(field(false))
    expect(visibility).toHaveBeenCalledExactlyOnceWith(false)
    expect(screen.queryByRole('dialog')).toBeNull()
    view.rerender(field(true))
    await screen.findByRole('dialog')
    view.rerender(field(false, false))
    expect(visibility).toHaveBeenCalledTimes(1)
  })

  it('submits civil dates unchanged across locales and clears a controlled date', () => {
    const form = (date: string | null) => <form><Picker label="日期" locale="en-US" value={date} name="opening" isReadOnly /></form>
    const { container, rerender } = render(form('2024-02-29'))
    const value = () => new FormData(container.querySelector('form')!).get('opening')
    expect(value()).toBe('2024-02-29')
    rerender(form(null))
    expect(value()).toBe('')
  })
})

it('discards a pending month choice if its fieldset is disabled before cancellation', () => {
  const { container } = render(<fieldset><Calendar label="月历" defaultValue="2026-01-12" /></fieldset>)
  const title = container.querySelector('.eu-month-title')!
  fireEvent.click(title)
  const button = container.querySelectorAll<HTMLButtonElement>('.eu-month-options button')[2]
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 48, 40))
  const pending: { cancel(): void; oncancel?: () => void } = { cancel() {} }
  const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: () => pending })
  try {
    fireEvent.click(button)
    expect(container.querySelector('.eu-month-cursor')).toBeInTheDocument()
    container.querySelector('fieldset')!.disabled = true
    act(() => pending.oncancel?.())
    expect(container.querySelector('.eu-month-cursor')).toBeNull()
    expect(button).toBeInTheDocument()
    expect(title).toHaveTextContent('2026')
  } finally {
    if (previous) Object.defineProperty(HTMLElement.prototype, 'animate', previous)
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  }
})

it('preserves one animated glyph per decimal place in localized date fields', () => {
  const previousCSS = Object.getOwnPropertyDescriptor(window, 'CSS')
  const previousAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate')
  Object.defineProperty(window, 'CSS', { configurable: true, value: { ...window.CSS, supports: () => true } })
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true, value: () => ({ cancel() {}, finished: new Promise(() => {}) }),
  })
  try {
    for (const [locale, digits] of [
      ['ar-EG-u-ca-gregory-nu-arab', '٢٠'], ['zh-CN-u-nu-hanidec', '二〇'], ['en-US-u-nu-mathbold', '𝟐𝟎'],
    ]) {
      const field = (day: string) => <DatePicker locale={locale} label="日期" value={'2026-11-' + day} />
      const { container, rerender, unmount } = render(field('19'))
      rerender(field('20'))
      const next = container.querySelector('[data-type=day] + .eu-date-ink > span:last-child')
      expect(next, locale).toBeInTheDocument()
      expect(Array.from(next!.children, glyph => glyph.getAttribute('data-digit')), locale).toEqual(Array.from(digits))
      unmount()
    }
  } finally {
    for (const [host, key, descriptor] of [
      [window, 'CSS', previousCSS], [HTMLElement.prototype, 'animate', previousAnimate],
    ] as const) {
      if (descriptor) Object.defineProperty(host, key, descriptor)
      else Reflect.deleteProperty(host, key)
    }
  }
})
