import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FocusSearch, SpotlightSearch } from '../src/index.js'
import { GlassFocusSearch, GlassSpotlightSearch, GlassTheme } from '../src/glass/index.js'

const first = { id: '', title: '潮汐之间' }
const second = { id: 'photo 2', title: '暮色晚风' }
const third = { id: 'photo%202', title: '湿地晨光' }
const items = [first, second, third]

function expectChoice(input: HTMLElement, title?: string) {
  const selected = screen.queryAllByRole('option', { selected: true })
  if (!title) {
    expect(selected).toHaveLength(0)
    expect(input).not.toHaveAttribute('aria-activedescendant')
    return
  }
  expect(selected).toHaveLength(1)
  expect(selected[0]).toHaveTextContent(title)
  expect(selected[0].id).toMatch(/^\S+$/)
  expect(input).toHaveAttribute('aria-activedescendant', selected[0].id)
  expect(document.getElementById(selected[0].id)).toBe(selected[0])
}

for (const glass of [false, true]) for (const global of [false, true]) {
  const Inline = glass ? GlassFocusSearch : FocusSearch
  const Global = glass ? GlassSpotlightSearch : SpotlightSearch
  function search(options: typeof items, submit: (item: typeof first) => void,
    onChange = (_: string, item?: typeof first) => { if (item) submit(item) }, value = '') {
    const field = global ? <Global items={options} onSelect={submit} /> :
      <Inline value={value} matches={options} onValueChange={onChange} />
    return glass ? <GlassTheme effects={false}>{field}</GlassTheme> : field
  }
  async function start(move = true) {
    const user = userEvent.setup(), submit = vi.fn()
    const view = render(search(items, submit))
    if (global) {
      // JSDOM doesn't implement the native top layer.
      const dialog = view.container.querySelector('dialog')!
      dialog.showModal ??= () => { dialog.open = true }
      dialog.close ??= () => { dialog.open = false }
      await user.click(screen.getByRole('button', { name: '全局搜索' }))
    } else {
      // A zero-sized search region dismisses the inline menu.
      vi.spyOn(view.container.querySelector('.eu-suite-search-wrap')!, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(20, 20, 240, 44))
      await user.click(screen.getByRole('combobox'))
      await user.keyboard('{ArrowDown}')
    }
    const input = screen.getByRole(global ? 'textbox' : 'combobox')
    expectChoice(input, first.title)
    if (move) {
      await user.keyboard('{ArrowDown}')
      expectChoice(input, second.title)
    }
    return { user, submit, input, ...view }
  }
  describe([glass ? 'glass' : 'default', global ? 'spotlight' : 'inline'].join(' '), () => {
    if (global) it('filters and submits without installing animation APIs on other elements', async () => {
      const original = Element.prototype.getAnimations
      const { user, submit, input, unmount } = await start()
      const viewport = screen.getByRole('listbox').closest('.eu-scroll-viewport')!
      expect(typeof viewport.getAnimations).toBe('function')
      expect(document.createElement('div').getAnimations).toBe(original)
      await user.type(input, '湿地')
      expectChoice(input, third.title)
      await user.keyboard('{Enter}')
      expect(submit).toHaveBeenCalledExactlyOnceWith(third)
      unmount()
      expect(viewport.getAnimations).toBe(original)
    })

    if (global) it('switches from automatic first result to an explicit mouse choice', async () => {
      const { submit, input, rerender } = await start(false)
      rerender(search([second, first, third], submit))
      expectChoice(input, second.title)
      const option = screen.getByRole('option', { selected: true })
      const event = createEvent.pointerMove(option)
      Object.defineProperties(event, { pointerType: { value: 'mouse' }, movementX: { value: 5 } })
      fireEvent(option, event)
      rerender(search(items, submit))
      expectChoice(input, second.title)
    })

    it('follows an explicit choice on reorder and commits the latest data and handler', async () => {
      const { user, submit, input, rerender } = await start()
      const updated = { ...second, title: '晚霞' }, latest = vi.fn()
      const list = screen.getByRole('listbox'), view = list.parentElement!
      const option = screen.getByRole('option', { selected: true })
      // Moving the second result to the end of a long scrollport at 1.25×.
      Object.defineProperty(list, 'offsetHeight', { value: 912 })
      vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 226.64))
      vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 1140))
      vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 1090, 300, 50))
      rerender(search([first, third, updated], latest))
      expectChoice(input, updated.title)
      // Rounding 730.688 down would leave the bottom outside the viewport.
      expect(view.scrollTop).toBe(731)
      await user.keyboard('{Enter}')
      expect(submit).not.toHaveBeenCalled()
      expect(latest).toHaveBeenCalledExactlyOnceWith(updated)
    })

    it('starts a fresh scroll at the top on a new query with the same results', async () => {
      const { input, user, submit, rerender } = await start()
      const view = screen.getByRole('listbox').parentElement!
      const rail = view.parentElement!.querySelector('.eu-scrollbar[data-orientation="vertical"]')!
      Object.defineProperty(view, 'scrollHeight', { value: 900 })
      function scroll(top: number) {
        view.scrollTop = top
        fireEvent.scroll(view)
      }
      scroll(154)
      expect(rail).toHaveAttribute('data-scroll-travel')
      if (global) await user.type(input, ' ')
      else rerender(search(items, submit, undefined, '新'))
      expect(view.scrollTop).toBe(0)
      fireEvent.scroll(view)
      expect(rail).not.toHaveAttribute('data-scroll-travel')
      scroll(127)
      expect(rail).not.toHaveAttribute('data-scroll-travel')
      scroll(128)
      expect(rail).toHaveAttribute('data-scroll-travel')
    })

    it('keeps both edges inside the scrollport with fractional line heights and zoom', async () => {
      const { input, submit, rerender } = await start()
      const list = screen.getByRole('listbox'), view = list.parentElement!
      const option = screen.getByRole('option', { selected: true })
      // The list is 783.25 CSS pixels tall at 1.25×. Rounding that first
      // changes the required offset from 543.15 to just under 543.
      list.style.height = '783.25px'
      Object.defineProperty(list, 'offsetHeight', { value: 783 })
      vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 300.125))
      const content = vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 979.0625))
      const row = vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 929.0625, 300, 50))
      rerender(search([first, third, second], submit))
      expect(view.scrollTop).toBe(544)
      content.mockReturnValue(new DOMRect(0, -680, 300, 979.0625))
      row.mockReturnValue(new DOMRect(0, -12.75, 300, 50))
      rerender(search(items, submit))
      expect(view.scrollTop).toBe(533)
      expectChoice(input, second.title)
    })

    it('tracks window changes and respects manual scrolling without ResizeObserver', async () => {
      const restore = window.ResizeObserver
      vi.stubGlobal('ResizeObserver', undefined)
      try {
        const { input, submit, rerender } = await start()
        const list = screen.getByRole('listbox'), view = list.parentElement!
        const option = screen.getByRole('option', { selected: true })
        Object.defineProperty(list, 'offsetHeight', { value: 320 })
        vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 240, 320))
        vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 240, 140))
        vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 156, 240, 40))
        fireEvent(window, new Event('resize'))
        await waitFor(() => expect(view.scrollTop).toBe(56))
        fireEvent.wheel(view, { deltaY: -56 })
        view.scrollTop = 0
        rerender(search([first, third, second], submit))
        expectChoice(input, second.title)
        expect(view.scrollTop).toBe(0)
      } finally { vi.stubGlobal('ResizeObserver', restore) }
    })

    it('follows wrapping text at a stable index until manual scrolling takes over', async () => {
      const { user, submit, input, rerender } = await start()
      const list = screen.getByRole('listbox'), view = list.parentElement!
      const option = screen.getByRole('option', { selected: true })
      // One title grows and another shrinks. The viewport, overall list height
      // and selected index all stay the same, so no resize event is delivered.
      Object.defineProperty(list, 'offsetHeight', { value: 310 })
      vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 240, 310))
      vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 240, 140))
      vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 150, 240, 40))
      const updated = { ...second, title: '傍晚' }
      const copy = [{ ...first, title: '海岸晨光与潮汐之间' }, updated, { ...third, title: '雾' }]
      rerender(search(copy, submit))
      expectChoice(input, updated.title)
      expect(view.scrollTop).toBe(50)

      // The parent can reuse the same array on the next render.
      view.scrollTop = 0
      copy[0].title += ' · 日出时分'
      rerender(search(copy, submit))
      expect(view.scrollTop).toBe(50)

      fireEvent.wheel(view, { deltaY: -50 })
      view.scrollTop = 0
      rerender(search([first, third, updated], submit))
      expect(view.scrollTop).toBe(0)
      expectChoice(input, updated.title)
      if (!global) {
        // The inline field clamps at the end, so there is no new ID.
        await user.keyboard('{ArrowDown}')
        expectChoice(input, updated.title)
        expect(view.scrollTop).toBe(50)
      }
      await user.keyboard('{Enter}')
      expect(submit).toHaveBeenCalledExactlyOnceWith(updated)
    })

    if (global) it('updates visual fields and activates the latest payload even when labels did not change', async () => {
      const { input, rerender, submit } = await start()
      const selected = { ...second, icon: <b>甲</b>, description: '初稿', revision: 1 }
      const records = [first, selected, third]
      rerender(search(records, submit))
      const option = screen.getByRole('option', { selected: true })
      expect(option).toHaveTextContent('甲')
      selected.description = '定稿'
      rerender(search(records, submit))
      expect(option).toHaveTextContent('定稿')
      selected.icon = <b>乙</b>
      rerender(search(records, submit))
      expect(option).toHaveTextContent('乙')

      const replacement = { ...selected, revision: 2 }
      const latest = vi.fn()
      rerender(search([first, replacement, third], latest))
      expectChoice(input, second.title)
      fireEvent.click(option, { detail: 0 })
      expect(submit).not.toHaveBeenCalled()
      expect(latest).toHaveBeenCalledExactlyOnceWith(replacement)
      expect(latest.mock.calls[0][0]).toBe(replacement)
    })

    if (global) it('drops a filtered choice when the parent refreshes items in place', async () => {
      const { user, input, submit, rerender } = await start()
      const copy = [{ ...first, title: '海岸晨光' }, { ...second, title: '海岸傍晚' }, third]
      rerender(search(copy, submit))
      await user.type(input, '海岸')
      await user.keyboard('{ArrowDown}')
      expectChoice(input, '海岸傍晚')
      copy[1] = { ...second, title: '林间暮色' }
      rerender(search(copy, submit))
      expect(screen.getAllByRole('option')).toHaveLength(1)
      expectChoice(input)
      await user.keyboard('{Enter}')
      expect(submit).not.toHaveBeenCalled()
    })

    it('keeps a hovered row still until a refresh moves that choice to another index', async () => {
      const { input, submit, rerender } = await start()
      const list = screen.getByRole('listbox'), view = list.parentElement!
      const option = screen.getByRole('option', { name: first.title })
      Object.defineProperty(list, 'offsetHeight', { value: 280 })
      vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -12, 240, 280))
      vi.spyOn(view, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 240, 140))
      const rect = vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -12, 240, 40))
      view.scrollTop = 12
      const hover = createEvent.pointerMove(option)
      Object.defineProperties(hover, { pointerType: { value: 'mouse' }, movementX: { value: 5 } })
      fireEvent(option, hover)
      expectChoice(input, first.title)
      expect(view.scrollTop).toBe(12)
      rect.mockReturnValue(new DOMRect(0, 228, 240, 40))
      rerender(search([third, second, first], submit))
      expectChoice(input, first.title)
      expect(view.scrollTop).toBe(140)
    })

    it('refreshes reused results before moving and submitting with stable handlers', async () => {
      const { user, submit, input, rerender } = await start()
      const copy = items.map(item => ({ ...item }))
      const change = (_: string, item?: typeof first) => { if (item) submit(item) }
      rerender(search(copy, submit, change))
      copy[1].title = '晚霞'
      const next = [...copy]
      rerender(search(next, submit, change))
      expectChoice(input, '晚霞')
      copy[2].title = '林间拂晓'
      rerender(search(next, submit, change))
      expect(screen.getByRole('option', { name: '林间拂晓' })).toHaveAttribute('aria-selected', 'false')
      await user.keyboard('{ArrowDown}')
      expectChoice(input, '林间拂晓')
      await user.keyboard('{Enter}')
      expect(submit).toHaveBeenCalledExactlyOnceWith({ id: third.id, title: '林间拂晓' })
    })
    it('drops a removed choice without silently promoting or restoring a result', async () => {
      const { user, submit, input, rerender } = await start()
      rerender(search([first, third], submit))
      expectChoice(input)
      rerender(search(items, submit))
      expectChoice(input)
      await user.keyboard('{Enter}')
      expect(submit).not.toHaveBeenCalled()
    })
  })
}
