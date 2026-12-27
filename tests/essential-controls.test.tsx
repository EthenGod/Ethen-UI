import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button, Description, DialogPanel, Label, ScrollArea, TextArea, TextField, Theme } from '../src/index.js'
import {
  GlassButton, GlassCheckbox, GlassDialog, GlassPopover, GlassScrollArea,
  GlassTabs, GlassTextArea, GlassTheme,
} from '../src/glass/index.js'

for (const glass of [false, true]) describe(glass ? 'glass text limit' : 'default text limit', () => {
  it('matches native maxlength for emoji, newlines, edits and reset without losing other hints', async () => {
    const ref = createRef<HTMLTextAreaElement>()
    const props = { ref, 'aria-describedby': 'hint' }
    render(<form aria-label="记录"><span id="hint">可选</span>
      {glass ? <GlassTheme effects={false}><GlassTextArea label="说明" maxLength={8} defaultValue="山🌊" {...props} /></GlassTheme>
        : <Theme><TextField maxLength={8} defaultValue="山🌊"><Label>说明</Label><TextArea {...props} /></TextField></Theme>}
    </form>)
    const note = screen.getByRole('textbox', { name: '说明' })
    expect(note).toBe(ref.current)
    expect(note).toHaveValue('山🌊')
    expect(note).toHaveAccessibleDescription('可选 还可输入 5 个字')
    fireEvent.input(note, { target: { value: '山🌊\r\n海' } })
    expect(note).toHaveAccessibleDescription('可选 还可输入 3 个字')
    await act(async () => screen.getByRole<HTMLFormElement>('form').reset())
    expect(note).toHaveAccessibleDescription('可选 还可输入 5 个字')
  })

  it('counts UTF-16 units during composition and preserves the selection', () => {
    render(glass
      ? <GlassTheme effects={false}><GlassTextArea label="说明" characterLimit={8} /></GlassTheme>
      : <Theme><TextField><Label>说明</Label><TextArea characterLimit={8} /></TextField></Theme>)
    const note = screen.getByRole<HTMLTextAreaElement>('textbox')
    fireEvent.compositionStart(note)
    fireEvent.input(note, { target: { value: 'e\u0301\r\n🌊han' }, isComposing: true })
    expect(note).toHaveAccessibleDescription('还可输入 0 个字')
    note.setSelectionRange(5, 8)
    fireEvent.compositionUpdate(note, { data: 'han' })
    expect([note.selectionStart, note.selectionEnd]).toEqual([5, 8])
    fireEvent.compositionEnd(note, { data: '汉' })
    fireEvent.input(note, { target: { value: 'e\u0301\n🌊汉' } })
    expect(note).toHaveAccessibleDescription('还可输入 2 个字')
  })

  it('remeasures after native reset even when the reset handler focuses the field', async () => {
    const ref = createRef<HTMLTextAreaElement>()
    render(<form aria-label="记录" onReset={() => ref.current?.focus()}>
      {glass ? <GlassTheme effects={false}><GlassTextArea label="说明" ref={ref} defaultValue="山" /></GlassTheme>
        : <Theme><TextField defaultValue="山"><Label>说明</Label><TextArea ref={ref} /></TextField></Theme>}
    </form>)
    const note = ref.current!
    const rail = document.querySelector('.eu-textarea-rail')!
    Object.defineProperties(note, { clientHeight: { value: 80 }, scrollHeight: { get: () => note.textLength > 4 ? 160 : 80 } })
    Object.defineProperty(rail, 'clientHeight', { value: 60 })
    fireEvent.input(note, { target: { value: '远处的日落' } })
    await waitFor(() => expect(rail).toHaveAttribute('data-overflow'))
    act(() => screen.getByRole<HTMLFormElement>('form').reset())
    expect(note).toHaveFocus()
    expect(note).toHaveValue('山')
    await waitFor(() => expect(rail).not.toHaveAttribute('data-overflow'))
  })

  it('measures the accepted draft once per input burst and cancels pending reads on unmount', async () => {
    function Editor() {
      const [value, setValue] = useState('')
      const change = (text: string) => { if (text.length <= 12) setValue(text) }
      return glass
        ? <GlassTheme effects={false}><GlassTextArea label="说明" characterLimit={12}
          value={value} onChange={event => change(event.currentTarget.value)} /></GlassTheme>
        : <Theme><TextField value={value} onChange={change}><Label>说明</Label><TextArea characterLimit={12} /></TextField></Theme>
    }
    const view = render(<Editor />)
    const note = screen.getByRole<HTMLTextAreaElement>('textbox')
    const rail = document.querySelector('.eu-textarea-rail')!
    const height = vi.fn(() => note.textLength > 4 ? 160 : 80)
    Object.defineProperties(note, { clientHeight: { value: 80 }, scrollHeight: { get: height } })
    Object.defineProperty(rail, 'clientHeight', { value: 60 })
    const edit = (value: string) => fireEvent.input(note, { target: { value } })
    const paint = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    edit('山')
    edit('山海')
    edit('山海之间的日落')
    await paint()
    expect(height).toHaveBeenCalledTimes(1)
    expect(rail).toHaveAttribute('data-overflow')
    edit('山海')
    edit('海'.repeat(20))
    await paint()
    expect(note).toHaveValue('山海')
    expect(note).toHaveAccessibleDescription('还可输入 10 个字')
    expect(rail).not.toHaveAttribute('data-overflow')
    expect(height).toHaveBeenCalledTimes(2)
    edit('山海之间的日落')
    view.unmount()
    await paint()
    expect(height).toHaveBeenCalledTimes(2)
  })

  it('uses the advisory limit for warnings without truncating pasted or submitted text', async () => {
    const user = userEvent.setup()
    render(<form aria-label="草稿">
      {glass ? <GlassTheme effects={false}><GlassTextArea label="说明" name="note" characterLimit={10} /></GlassTheme>
        : <Theme><TextField name="note"><Label>说明</Label><TextArea characterLimit={10} /></TextField></Theme>}
    </form>)
    const input = screen.getByRole('textbox')
    const meter = document.querySelector('.eu-textarea-meter')
    const digits = meter?.querySelector('.eu-meter-digits')
    const units = digits?.lastElementChild
    expect(digits).toHaveTextContent(/^10$/)
    await user.click(input)
    await user.paste('123456789')
    expect(digits?.lastElementChild).toBe(units)
    expect(meter).toHaveAttribute('data-state', 'low')
    await user.paste('0')
    expect(meter).toHaveAttribute('data-state', 'full')
    await user.paste('🌊')
    expect(input).toHaveAccessibleDescription('已超出 2 个字')
    expect(digits).toHaveTextContent(/^2$/)
    const form = screen.getByRole<HTMLFormElement>('form')
    expect(new FormData(form).get('note')).toEqual('1234567890🌊')
    await act(async () => form.reset())
    expect(input).toHaveAccessibleDescription('还可输入 10 个字')
    expect(digits).toHaveTextContent(/^10$/)
    expect(digits?.lastElementChild).toBe(units)
    expect(meter).not.toHaveAttribute('data-state')
  })

  it('keeps decimal places and the meter mounted when crossing four digits and resetting', async () => {
    render(<form aria-label="草稿">{glass
      ? <GlassTheme effects={false}><GlassTextArea label="说明" characterLimit={1000} /></GlassTheme>
      : <Theme><TextField><Label>说明</Label><TextArea characterLimit={1000} /></TextField></Theme>}
    </form>)
    const input = screen.getByRole('textbox')
    const svg = document.querySelector<SVGSVGElement>('.eu-textarea-meter svg')!
    const width = () => svg.parentElement!.style.getPropertyValue('--eu-meter-width')
    expect(svg).toHaveAttribute('width', '32')
    const units = svg.querySelector('text:last-child')
    const track = svg.querySelector('rect')!
    expect(width()).toBe('44px')
    expect(track).toHaveAttribute('rx', '9')
    for (const length of [1, 900, 901, 2000, 11000, 1999]) {
      fireEvent.input(input, { target: { value: '海'.repeat(length) } })
      const count = Math.abs(length - 1000)
      expect(svg).toHaveTextContent(String(count))
      expect(width()).toBe(count < 1000 ? '32px' : count < 10000 ? '44px' : '52px')
      expect(track).toHaveAttribute('rx', count < 1000 ? '14' : '9')
      expect(svg.querySelector('text:last-child')).toBe(units)
    }
    await act(async () => screen.getByRole<HTMLFormElement>('form').reset())
    expect(width()).toBe('44px')
    expect(input).toHaveAccessibleDescription('还可输入 1000 个字')
  })

  it('shows warning-only counts from the last 10% and preserves the field hint', async () => {
    const user = userEvent.setup()
    const props = { characterLimit: 10, counterMode: 'warning', resize: 'none', 'aria-describedby': 'extra' } as const
    render(<><span id="extra">可选</span>{glass
      ? <GlassTheme effects={false}><GlassTextArea label="说明" {...props} /></GlassTheme>
      : <Theme><TextField><Label>说明</Label><TextArea {...props} /></TextField></Theme>}</>)
    const note = screen.getByRole('textbox')
    const meter = document.querySelector('.eu-textarea-meter')
    expect(document.querySelector('.eu-textarea-grip')).toBeNull()
    await user.click(note)
    await user.paste('12345678')
    expect(meter).toHaveAttribute('aria-hidden', 'true')
    expect(note).toHaveAccessibleDescription('可选')
    await user.paste('9')
    expect(meter).not.toHaveAttribute('aria-hidden')
    expect(note).toHaveAccessibleDescription('可选 还可输入 1 个字')
    await user.paste('01')
    expect(note).toHaveAccessibleDescription('可选 已超出 1 个字')
    await user.keyboard('{Backspace>3/}')
    expect(note).toHaveAccessibleDescription('可选')
    expect(meter).toHaveAttribute('aria-hidden', 'true')
  })

  it('reads the current draft when an advisory limit returns', () => {
    const field = (characterLimit?: number) => {
      const props = { characterLimit, counterMode: 'warning' } as const
      return glass
        ? <GlassTheme effects={false}><GlassTextArea label="说明" {...props} /></GlassTheme>
        : <Theme><TextField><Label>说明</Label><TextArea {...props} /></TextField></Theme>
    }
    const { rerender } = render(field(10))
    const note = screen.getByRole<HTMLTextAreaElement>('textbox')
    rerender(field())
    fireEvent.input(note, { target: { value: '夜'.repeat(12) } })
    note.setSelectionRange(2, 5)
    rerender(field(10))
    expect(note).toHaveAccessibleDescription('已超出 2 个字')
    expect([note.selectionStart, note.selectionEnd]).toEqual([2, 5])
  })

  it('tracks external values, changed limits and unlimited fields', () => {
    const field = (value: string, maxLength?: number) => glass
      ? <GlassTheme effects={false}><GlassTextArea label="说明" readOnly value={value} maxLength={maxLength} /></GlassTheme>
      : <Theme><TextField value={value} maxLength={maxLength} isReadOnly><Label>说明</Label><TextArea /></TextField></Theme>
    const view = render(field('海岸'))
    const note = screen.getByRole('textbox')
    expect(note).not.toHaveAccessibleDescription()
    view.rerender(field('海\r\n🌊\r岸', 8))
    expect(note).toHaveValue('海\n🌊\n岸')
    expect(note).toHaveAccessibleDescription('还可输入 2 个字')
    view.rerender(field('海', 6))
    expect(note).toHaveAccessibleDescription('还可输入 5 个字')
    view.rerender(field('海岸', 1))
    expect(note).toHaveAccessibleDescription('已超出 1 个字')
  })
})

it('keeps the field hint and a custom description alongside the remaining count', () => {
  render(<Theme>
    <span id="extra">附注</span>
    <TextField maxLength={80}>
      <Label>作品</Label>
      <TextArea.Root aria-describedby="extra" />
      <Description>选填</Description>
    </TextField>
  </Theme>)
  expect(screen.getByRole('textbox', { name: '作品' })).toHaveAccessibleDescription('选填 附注 还可输入 80 个字')
})

describe('glass form fields', () => {
  it('keeps native text, submission, reset, labels, validation, refs and descriptions', async () => {
    const user = userEvent.setup()
    const check = createRef<HTMLInputElement>(), text = createRef<HTMLTextAreaElement>()
    const changed = vi.fn()
    render(<GlassTheme effects={false}><form aria-label="编辑">
      <div id="quota">还可输入 60 字</div>
      <GlassTextArea ref={text} name="note" required label="说明" defaultValue="原稿"
        description="写给同事" error="需要日期" aria-describedby="quota" rows={4} />
      <GlassCheckbox ref={check} label="附上原图" name="source" value="original" required
        onCheckedChange={changed} description="保留原始分辨率" error="请确认" />
      <GlassCheckbox label="保留位置" name="location" defaultChecked disabled />
      <button type="reset">重置</button>
    </form></GlassTheme>)
    const form = screen.getByRole<HTMLFormElement>('form', { name: '编辑' })
    const note = screen.getByRole('textbox', { name: '说明' })
    expect(note).toBe(text.current)
    expect(note).toHaveAttribute('rows', '4')
    expect(note).toHaveAccessibleDescription('还可输入 60 字 写给同事 需要日期')
    expect(note).toHaveAttribute('aria-invalid', 'true')
    expect(check.current).toBe(screen.getByRole('checkbox', { name: '附上原图' }))
    expect(check.current).toHaveAccessibleDescription('保留原始分辨率 请确认')
    expect(check.current).toBeRequired()
    expect(form.checkValidity()).toBe(false)
    await user.type(note, '{Enter}第二行')
    await user.click(screen.getByText('附上原图'))
    expect(changed).not.toHaveBeenCalled()
    await user.click(check.current!)
    expect(changed).toHaveBeenCalledExactlyOnceWith(true)
    expect(form.checkValidity()).toBe(true)
    expect(Object.fromEntries(new FormData(form))).toEqual({ note: '原稿\n第二行', source: 'original' })
    await user.click(screen.getByText('重置'))
    expect(note).toHaveValue('原稿')
    expect(check.current).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '保留位置' })).toBeDisabled()
    expect(Object.fromEntries(new FormData(form))).toEqual({ note: '原稿' })
  })

  it('resets an uncontrolled counter with the current external form and honors cancellation', async () => {
    const field = (form: string) => <>
      <form id="a" aria-label="旧稿" /><form id="b" aria-label="新稿" />
      <GlassTextArea label="说明" form={form} defaultValue="山🌊" characterLimit={8} />
    </>
    const view = render(field('a'))
    const note = screen.getByRole<HTMLTextAreaElement>('textbox')
    fireEvent.input(note, { target: { value: '海'.repeat(10) } })
    view.rerender(field('b'))
    const current = screen.getByRole<HTMLFormElement>('form', { name: '新稿' })
    expect(note.form).toBe(current)
    current.addEventListener('reset', event => event.preventDefault(), { once: true })
    await act(async () => current.reset())
    expect(note).toHaveAccessibleDescription('已超出 2 个字')
    await act(async () => current.reset())
    expect(note).toHaveValue('山🌊')
    expect(note).toHaveAccessibleDescription('还可输入 5 个字')
  })

  it('retains controlled mixed state when a change is declined, then accepts a new boolean', async () => {
    const user = userEvent.setup(), changed = vi.fn()
    const field = (checked: boolean | 'mixed') => <GlassCheckbox label="选择本组" checked={checked} onCheckedChange={changed} />
    const view = render(field('mixed'))
    const box = screen.getByRole('checkbox')
    expect(box).toBePartiallyChecked()
    await user.tab()
    await user.keyboard(' ')
    expect(changed).toHaveBeenCalledExactlyOnceWith(true)
    expect(box).toBePartiallyChecked()
    expect(box).not.toBeChecked()
    view.rerender(field(true))
    expect(box).not.toBePartiallyChecked()
    expect(box).toBeChecked()
    await user.click(box)
    expect(changed).toHaveBeenLastCalledWith(false)
    expect(box).toBeChecked()
  })

  it('allows external forms, controlled multiline edits and read-only values', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<><form id="external" aria-label="原稿" />
      <GlassTextArea label="说明" form="external" name="text" value={'一\n二'} onChange={event => change(event.target.value)} />
      <GlassTextArea label="稿件编号" readOnly defaultValue="A12" />
      <GlassCheckbox label="通知" name="notify" defaultChecked form="external" />
    </>)
    await user.type(screen.getByRole('textbox', { name: '说明' }), '三')
    expect(change).toHaveBeenCalledWith('一\n二三')
    expect(screen.getByRole('textbox', { name: '说明' })).toHaveValue('一\n二')
    expect(screen.getByRole('textbox', { name: '稿件编号' })).toHaveAttribute('readonly')
    expect(Object.fromEntries(new FormData(screen.getByRole<HTMLFormElement>('form')))).toEqual({ text: '一\n二', notify: 'on' })
  })
})

describe('glass content tabs', () => {
  const items = [
    { value: 'photos', label: '照片', content: <input aria-label="图片标题" /> },
    { value: 'videos', label: '视频', content: '不可用', disabled: true },
    { value: 'favorites', label: '收藏', content: '我的收藏' },
  ] as const

  it('links the panel, skips disabled tabs, and keeps a single shared lens', async () => {
    const user = userEvent.setup(), changed = vi.fn()
    render(<GlassTheme effects={false}><GlassTabs label="内容" items={items} onValueChange={changed} /></GlassTheme>)
    const tabs = screen.getByRole('tablist', { name: '内容' })
    const first = within(tabs).getByRole('tab', { name: '照片', selected: true })
    expect(first.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel', { name: '照片' }).id)
    expect(tabs.querySelectorAll('.dk-selection-pane')).toHaveLength(1)
    await user.tab()
    expect(first).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: '收藏', selected: true })).toHaveFocus()
    expect(changed).toHaveBeenCalledExactlyOnceWith('favorites')
    expect(screen.getByRole('tabpanel', { name: '收藏' })).toHaveTextContent('我的收藏')
    await user.keyboard('{Home}')
    expect(first).toHaveFocus()
    expect(screen.getByRole('tabpanel', { name: '照片' })).toBeInTheDocument()
  })

  it('starts on the first available tab without synthesizing a user selection', async () => {
    const changed = vi.fn()
    render(<GlassTabs label="内容" items={items.slice(1)} onValueChange={changed} />)
    await userEvent.tab()
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('收藏')
    expect(screen.getByRole('tab', { name: '收藏' })).toHaveFocus()
    expect(changed).not.toHaveBeenCalled()
  })

  it('separates focus from selection in manual mode and preserves local content on request', async () => {
    const user = userEvent.setup()
    render(<GlassTabs label="内容" items={items} defaultValue="photos" keepMounted keyboardActivation="manual" />)
    const title = screen.getByRole('textbox')
    await user.type(title, '草稿')
    await user.click(screen.getByRole('tab', { name: '照片' }))
    await user.keyboard('{End}')
    const next = screen.getByRole('tab', { name: '收藏', selected: false })
    expect(next).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(next).toHaveAttribute('aria-selected', 'true')
    expect(title.closest('[inert]')).toBeTruthy()
    await user.keyboard('{Home} ')
    expect(screen.getByRole('textbox')).toHaveValue('草稿')
  })

  it('leaves controlled selection to the caller', async () => {
    const changed = vi.fn()
    render(<GlassTabs label="内容" items={items} value="photos" onValueChange={changed} />)
    await userEvent.click(screen.getByRole('tab', { name: '收藏' }))
    expect(changed).toHaveBeenCalledWith('favorites')
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('照片')
  })
})

describe('interactive overlays', () => {
  it('portals to the nearest glass theme and closes from Escape or an explicit action', async () => {
    const user = userEvent.setup()
    const changed = vi.fn()
    render(<Theme><GlassTheme effects={false}><GlassPopover label="批注" trigger={<GlassButton>修改</GlassButton>}
      onOpenChange={changed}>{({ close }) => <><GlassTextArea label="说明" /><GlassButton onPress={close}>完成</GlassButton></>}
    </GlassPopover></GlassTheme></Theme>)
    const trigger = screen.getByRole('button', { name: '修改' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: '批注' })
    expect(dialog.closest('.eu-glass-theme')).toBeTruthy()
    expect(dialog.id).not.toBe('')
    expect(trigger).toHaveAttribute('aria-controls', dialog.id)
    expect(dialog.closest('.eu-collection-popup')).not.toHaveAttribute('aria-labelledby')
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('button', { name: '完成' }))
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(changed.mock.calls.flat()).toEqual([true, false, true, false])
  })

  for (const glass of [false, true]) {
    it('protects an important decision, focuses cancel and preserves Escape in ' + (glass ? 'glass' : 'default'), async () => {
      const user = userEvent.setup()
      function Confirm() {
        const [open, setOpen] = useState(false)
        const props = { open, onOpenChange: setOpen, title: '移除影集？', description: '原图保留', role: 'alertdialog' as const }
        if (glass) return <GlassTheme effects={false}><GlassDialog {...props} trigger="移除"
          actions={<GlassButton>确认</GlassButton>} /></GlassTheme>
        return <Theme><Button onPress={() => setOpen(true)}>移除</Button>
          <DialogPanel {...props} actions={<><Button slot="close" autoFocus>取消</Button><Button>确认</Button></>} />
        </Theme>
      }
      render(<Confirm />)
      const opener = screen.getByRole('button', { name: '移除' })
      await user.tab()
      await user.keyboard('{Enter}')
      const alert = await screen.findByRole('alertdialog', { name: '移除影集？' })
      expect(alert).toHaveAccessibleDescription('原图保留')
      const cancel = screen.getByRole('button', { name: '取消' })
      await waitFor(() => expect(cancel).toHaveFocus())
      const shade = alert.closest(glass ? '.eu-glass-overlay' : '.modal__backdrop')!
      expect(shade).toBeTruthy()
      await user.click(shade)
      expect(alert).toBeInTheDocument()
      await waitFor(() => expect(cancel).toHaveFocus())
      await user.keyboard('{Escape}')
      await waitFor(() => expect(alert).not.toBeInTheDocument())
      await waitFor(() => expect(opener).toHaveFocus())
      await user.click(opener)
      await user.click(await screen.findByRole('button', { name: '取消' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    })
  }
})

it.each([ScrollArea, GlassScrollArea])('exposes named scrollports and resets only vertical travel on a new result set', Area => {
  const display = (key: string) => <Area label="原始记录" resetKey={key} style={{ maxHeight: 120 }}>原始内容</Area>
  const view = render(display('a'))
  const port = screen.getByRole('region', { name: '原始记录' })
  expect(port.parentElement).toHaveStyle({ maxHeight: '120px' })
  expect(port.parentElement?.querySelectorAll('.eu-scroll-thumb')).toHaveLength(2)
  act(() => { port.scrollTop = 60; port.scrollLeft = 12; fireEvent.scroll(port) })
  view.rerender(display('a'))
  expect(port.scrollTop).toBe(60)
  view.rerender(display('b'))
  expect(port.scrollTop).toBe(0)
  expect(port.scrollLeft).toBe(12)
})
