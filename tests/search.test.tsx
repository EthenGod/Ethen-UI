import { createEvent, fireEvent, render, screen } from '@testing-library/react'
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
    onChange = (_: string, item?: typeof first) => { if (item) submit(item) }) {
    const field = global ? <Global items={options} onSelect={submit} /> :
      <Inline value="" matches={options} onValueChange={onChange} />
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
      expect(view.scrollTop).toBeCloseTo(730.688, 2)
      await user.keyboard('{Enter}')
      expect(submit).not.toHaveBeenCalled()
      expect(latest).toHaveBeenCalledExactlyOnceWith(updated)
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
