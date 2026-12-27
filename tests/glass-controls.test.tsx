import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Theme } from '../src/theme.js'
import {
  GlassButton, GlassDialog, GlassField, GlassSegmented, GlassSelect,
  GlassSlider, GlassSwitch, GlassTheme, GlassTooltip,
} from '../src/glass/index.js'

describe('complete glass controls', () => {
  it('does not reset a fixed selection pane when only the viewport changes', async () => {
    const { container } = render(<GlassTheme effects={false}><GlassSegmented label="时段" value="day" onChange={() => {}}
      options={[{ value: 'day', label: '日' }, { value: 'week', label: '周' }]} /></GlassTheme>)
    const group = container.querySelector('.dk-selection-pane')!.parentElement!
    await waitFor(() => expect(group).toHaveAttribute('data-dk-selection-ready'))
    const remove = vi.spyOn(group, 'removeAttribute')
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1011)
    try {
      fireEvent(window, new Event('resize'))
      expect(remove).not.toHaveBeenCalledWith('data-dk-selection-ready')
    } finally {
      width.mockRestore()
      remove.mockRestore()
    }
  })

  it('blocks pending presses, preserves focus, and resumes its first completed press', async () => {
    const user = userEvent.setup()
    const press = vi.fn()
    const view = render(<GlassTheme effects={false}><GlassButton onPress={press}>保存</GlassButton></GlassTheme>)
    await user.tab()
    expect(screen.getByRole('button', { name: '保存' })).toHaveFocus()
    view.rerender(<GlassTheme effects={false}><GlassButton pending onPress={press}>保存</GlassButton></GlassTheme>)
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(press).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '保存' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: '保存' })).toHaveAttribute('data-pending', 'true')
    expect(screen.getByRole('button', { name: '保存' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: '保存' })).toHaveFocus()
    view.rerender(<GlassTheme effects={false}><GlassButton onPress={press}>保存</GlassButton></GlassTheme>)
    await user.click(screen.getByRole('button', { name: '保存' }))
    expect(press).toHaveBeenCalledTimes(1)
  })

  it('attaches picker scroll listeners only when the native control supports the enhanced appearance', () => {
    const originalCSS = Object.getOwnPropertyDescriptor(globalThis, 'CSS')
    const listen = vi.spyOn(HTMLDivElement.prototype, 'addEventListener')
    let enhancedAppearance = false
    // Simulate a browser that parses ::picker(select) independently of base-select.
    const supports = (...parts: string[]) => {
      const query = parts.join(':')
      return query.includes('base-select') ? enhancedAppearance : query.includes('::picker(select)')
    }
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { ...globalThis.CSS, supports } })
    try {
      const field = (key: string) => <GlassSelect key={key} label="输出规格"><option>校样</option></GlassSelect>
      const view = render(field('native'))
      const hasScrollListener = () => {
        const anchor = screen.getByRole('combobox', { name: '输出规格' }).parentElement
        return listen.mock.calls.some(([name], i) => name === 'wheel' && listen.mock.contexts[i] === anchor)
      }
      expect(hasScrollListener()).toBe(false)
      enhancedAppearance = true
      view.rerender(field('enhanced'))
      expect(hasScrollListener()).toBe(true)
      view.unmount()
    } finally {
      if (originalCSS) Object.defineProperty(globalThis, 'CSS', originalCSS)
      else Reflect.deleteProperty(globalThis, 'CSS')
    }
  })

  it('keeps picker validation, a caller description and the native select ref together', () => {
    const ref = createRef<HTMLSelectElement>()
    const view = render(<><span id="scope">仅此文档</span><GlassSelect label="字号" description="排版选项"
      aria-describedby="scope" error="请选择字号" ref={ref}><option>标准</option></GlassSelect></>)
    const select = screen.getByRole('combobox', { name: '字号' })
    expect(ref.current).toBe(select)
    expect(view.container.querySelector('.eu-glass-required')).toBeNull()
    expect(select).toHaveAccessibleDescription('仅此文档 排版选项 请选择字号')
    expect(select).toHaveAttribute('aria-invalid', 'true')
    view.rerender(<><span id="scope">仅此文档</span><GlassSelect label="字号" aria-describedby="scope" ref={ref}><option>标准</option></GlassSelect></>)
    expect(ref.current).toBe(select)
    expect(select).toHaveAccessibleDescription('仅此文档')
    expect(select).not.toHaveAttribute('aria-invalid')
  })

  it('retains native labels, validation associations, and submitted select values', async () => {
    const user = userEvent.setup()
    render(<GlassTheme effects={false}><form aria-label="设置">
      <GlassField label="名称" name="name" defaultValue="Ethen" required description="项目名称" error="名称已存在" />
      <GlassSelect label="模式" name="mode" defaultValue="light" required><option value="light">浅色</option><option value="dark">深色</option></GlassSelect>
    </form></GlassTheme>)
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: '名称' })
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: '模式' })
    for (const control of [field, select]) {
      expect(control).toBeRequired()
      expect(control.labels?.[0].querySelector('[aria-hidden="true"]')).toHaveTextContent('*')
    }
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('项目名称 名称已存在')
    await user.selectOptions(select, 'dark')
    expect(new FormData(screen.getByRole('form', { name: '设置' }) as HTMLFormElement).get('mode')).toBe('dark')
  })

  it('submits the switch state and blocks interaction while pending', async () => {
    const user = userEvent.setup()
    const changed = vi.fn()
    const view = render(<GlassTheme effects={false}><form aria-label="偏好"><GlassSwitch label="同步" name="sync" onCheckedChange={changed} /></form></GlassTheme>)
    await user.click(screen.getByRole('switch', { name: '同步' }))
    expect(changed).toHaveBeenLastCalledWith(true)
    expect(new FormData(screen.getByRole('form', { name: '偏好' }) as HTMLFormElement).has('sync')).toBe(true)
    view.rerender(<GlassTheme effects={false}><form aria-label="偏好"><GlassSwitch label="同步" name="sync" checked pending onCheckedChange={changed} /></form></GlassTheme>)
    await user.click(screen.getByRole('switch', { name: '同步' }))
    expect(changed).toHaveBeenCalledTimes(1)
    view.rerender(<GlassTheme effects={false}><form aria-label="偏好"><GlassSwitch label="同步" name="sync" checked onCheckedChange={changed} /></form></GlassTheme>)
    const controlled = screen.getByRole('switch', { name: '同步' })
    controlled.focus()
    await user.keyboard(' ')
    expect(changed).toHaveBeenCalledTimes(2)
    expect(changed).toHaveBeenLastCalledWith(false)
    expect(controlled).toBeChecked()
  })

  it('skips disabled segments with the keyboard and preserves the selected form value', async () => {
    const user = userEvent.setup()
    function Example() {
      const [value, setValue] = useState('a')
      return <GlassTheme effects={false}><form aria-label="分段"><GlassSegmented label="内容" name="view" value={value} onChange={setValue}
        options={[{ value: 'a', label: '音乐' }, { value: 'b', label: '不可用', disabled: true }, { value: 'c', label: '视频' }]} /></form></GlassTheme>
    }
    render(<Example />)
    await user.tab()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: '视频' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '视频' })).toHaveFocus()
    expect(new FormData(screen.getByRole('form', { name: '分段' }) as HTMLFormElement).get('view')).toBe('c')
    await user.keyboard('{Home}')
    expect(screen.getByRole('radio', { name: '音乐' })).toHaveAttribute('aria-checked', 'true')
  })

  it('keeps an icon-only range named, form-associated and readable at zero', () => {
    render(<GlassTheme effects={false}><form>
      <GlassSlider label="音量" hideLabel name="volume" unit="%" value={0} onValueChange={() => {}} />
    </form></GlassTheme>)
    const input = screen.getByRole('slider', { name: '音量' })
    expect(input).toHaveAttribute('aria-valuetext', '0 %')
    expect(screen.queryByText('音量')).toBeNull()
    expect(new FormData(input.closest('form')!).get('volume')).toBe('0')
  })

  it('respects inherited disabled state and flushes a drag before its first frame', () => {
    const change = vi.fn()
    render(<GlassTheme effects={false}><fieldset disabled>
      <legend><GlassSlider label="启用" value={30} onValueChange={change} /></legend>
      <GlassSlider label="禁用" value={30} onValueChange={change} />
    </fieldset></GlassTheme>)
    function begin(name: string) {
      const input = screen.getByRole('slider', { name })
      const rail = input.parentElement!.querySelector('.dk-slider-rail')!
      vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 8))
      fireEvent.pointerDown(input.nextElementSibling!, { clientX: 68, isPrimary: true, pointerId: 1, button: 0 })
      return input
    }
    const end = (input: HTMLElement) => fireEvent.pointerUp(input, { clientX: 148, pointerId: 1 })
    const blocked = begin('禁用')
    expect(blocked.parentElement).not.toHaveClass('is-scrubbing')
    end(blocked)
    const group = blocked.closest('fieldset')!
    group.disabled = false
    const aborted = begin('禁用')
    expect(aborted.parentElement).toHaveClass('is-scrubbing')
    group.disabled = true
    end(aborted)
    expect(aborted.parentElement).not.toHaveClass('is-scrubbing')
    expect(change).not.toHaveBeenCalled()
    end(begin('启用'))
    expect(change).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenCalledWith(70)
  })

  it('retains fractional slider values and reacts to controlled updates', () => {
    const changed = vi.fn()
    const view = render(<GlassTheme effects={false} motion="reduced"><GlassSlider label="强度" min={0} max={2} step={.1} value={.7} onValueChange={changed} unit="倍" /></GlassTheme>)
    const slider = screen.getByRole('slider', { name: '强度' })
    expect(slider).toHaveAttribute('aria-valuetext', '0.7 倍')
    fireEvent.change(slider, { target: { value: '0.8' } })
    expect(changed).toHaveBeenCalledWith(.8)
    view.rerender(<GlassTheme effects={false} motion="reduced"><GlassSlider label="强度" min={0} max={2} step={.1} value={1.2} onValueChange={changed} unit="倍" /></GlassTheme>)
    expect(slider).toHaveValue('1.2')
  })

  it('portals a sheet into its glass scope and returns focus after Escape', async () => {
    const user = userEvent.setup()
    render(<Theme mode="light"><GlassTheme mode="dark" effects={false} motion="reduced">
      <GlassDialog trigger="打开玻璃抽屉" title="材质设置" description="独立的玻璃主题" variant="sheet"><GlassField label="备注" /></GlassDialog>
    </GlassTheme></Theme>)
    const trigger = screen.getByRole('button', { name: '打开玻璃抽屉' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: '材质设置' })
    expect(dialog.closest('[data-dk-mode]')).toHaveAttribute('data-dk-mode', 'dark')
    expect(dialog).toHaveAccessibleDescription('独立的玻璃主题')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('exposes tooltips to keyboard users in the same glass scope', async () => {
    const user = userEvent.setup()
    render(<GlassTheme mode="dark" effects={false}><GlassTooltip label="保留你的修改"><GlassButton>说明</GlassButton></GlassTooltip></GlassTheme>)
    await user.tab()
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('保留你的修改')
    expect(tooltip.closest('[data-dk-mode]')).toHaveAttribute('data-dk-mode', 'dark')
  })

  it('keeps the reason on a focusable unavailable action and releases a disabled trigger', async () => {
    const user = userEvent.setup()
    const view = (disabled: boolean) => <GlassTheme effects={false}>
      <GlassTooltip label="请先选择照片">
        <GlassButton aria-disabled="true" isDisabled={disabled}>导出</GlassButton>
      </GlassTooltip>
    </GlassTheme>
    const { rerender } = render(view(false))
    await user.tab()
    const action = screen.getByRole('button', { name: '导出' })
    expect(action).toHaveFocus()
    await waitFor(() => expect(action).toHaveAccessibleDescription('请先选择照片'))
    rerender(view(true))
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    expect(action).not.toHaveAttribute('aria-describedby')
  })

  it('follows the standalone system reduced-motion preference and releases listeners', () => {
    const listeners = new Set<() => void>()
    const motion = { matches: false, addEventListener: (_event: string, notify: () => void) => listeners.add(notify), removeEventListener: (_event: string, notify: () => void) => listeners.delete(notify) }
    vi.spyOn(window, 'matchMedia').mockImplementation(query => query.includes('reduced-motion') ? motion as unknown as MediaQueryList : { matches: false, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList)
    const view = render(<GlassTheme effects={false}><GlassButton>操作</GlassButton></GlassTheme>)
    act(() => { motion.matches = true; listeners.forEach(notify => notify()) })
    expect(view.container.firstChild).toHaveAttribute('data-eu-glass-reduced', 'true')
    view.unmount()
    expect(listeners.size).toBe(0)
  })
})
