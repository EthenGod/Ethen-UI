import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeMotionContext } from '../src/lib/theme-motion.js'
import { Breadcrumb, Pagination, Kbd } from '../src/index.js'
import { GlassBreadcrumb, GlassPagination, GlassKbd } from '../src/glass/index.js'

for (const [skin, Trail, Pages, Key] of [
  ['default', Breadcrumb, Pagination, Kbd],
  ['glass', GlassBreadcrumb, GlassPagination, GlassKbd],
] as const) describe(skin + ' navigation', () => {
  it('distinguishes real links, in-app actions and the current location', async () => {
    const user = userEvent.setup()
    const open = vi.fn(), submit = vi.fn()
    const ref = createRef<HTMLElement>()
    render(<form onSubmit={submit}>
      <Trail ref={ref} aria-label="当前位置" ancestors={[
        { label: '首页', href: '/' }, { label: '归档', onPress: open },
      ]} current="春天" />
      <Key aria-label="回车">Enter</Key>
    </form>)
    expect(ref.current).toBe(screen.getByRole('navigation', { name: '当前位置' }))
    expect(screen.getByRole('link')).toHaveAttribute('href', '/')
    expect(screen.getByRole('listitem', { current: 'page' })).toHaveTextContent('春天')
    expect(screen.getByLabelText('回车').tagName).toBe('KBD')
    await user.tab()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(open).toHaveBeenCalledTimes(1)
    expect(submit).not.toHaveBeenCalled()
  })

  it('does not measure or replay old page transitions across a motion change', () => {
    const pages = (page: number, reduced: boolean) => <ThemeMotionContext.Provider value={reduced}>
      <Pages page={page} pageCount={5} onPageChange={() => {}} />
    </ThemeMotionContext.Provider>
    const { container, rerender } = render(pages(2, false))
    const next = screen.getByRole('button', { name: '下一页' })
    next.focus()
    const motions = () => container.querySelectorAll('[data-eu-page-motion]')
    rerender(pages(3, false))
    expect(motions()).toHaveLength(1)
    rerender(pages(3, true))
    expect(motions()).toHaveLength(0)
    const read = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get')
    try {
      rerender(pages(4, true))
      expect(read).not.toHaveBeenCalled()
    } finally { read.mockRestore() }
    rerender(pages(4, false))
    expect(motions()).toHaveLength(0)
    rerender(pages(3, false))
    expect(motions()).toHaveLength(1)
    expect(motions()[0]).toHaveTextContent('2')
    expect(next).toHaveFocus()
  })

  it('keeps the keyboard target across shifts and ignores current and boundary actions', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    function List() {
      const [page, setPage] = useState(2)
      return <Pages page={page} pageCount={4} onPageChange={n => { change(n); setPage(n) }} />
    }
    render(<List />)
    const third = screen.getByRole('button', { name: '第 3 页，共 4 页' })
    await user.click(third)
    expect(third).toHaveFocus()
    expect(third).toHaveAttribute('aria-current', 'page')
    await user.keyboard(' ')
    const next = screen.getByRole('button', { name: '下一页' })
    await user.click(next)
    await user.keyboard('{Enter}')
    expect(next).toHaveFocus()
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(change.mock.calls).toEqual([[3], [4]])
  })

  it('recovers a removed page without taking focus from a filter or a surviving page', () => {
    const list = (count: number) => <>
      <input aria-label="筛选" />
      <Pages page={3} pageCount={count} onPageChange={() => {}} />
    </>
    const { rerender } = render(list(3))
    screen.getByRole('button', { current: 'page' }).focus()
    rerender(list(2))
    expect(screen.getByRole('button', { name: '第 2 页，共 2 页' })).toHaveFocus()
    rerender(list(3))
    expect(screen.getByRole('button', { name: '第 2 页，共 3 页' })).toHaveFocus()
    screen.getByRole('textbox').focus()
    rerender(list(2))
    expect(screen.getByRole('textbox')).toHaveFocus()
  })

  it('keeps focus when an in-place URL change replaces the active arrow at a boundary', () => {
    const view = (page: number) => <Pages page={page} pageCount={3} hrefForPage={n => '?page=' + n} />
    const { rerender } = render(view(2))
    for (const [arrow, page] of [['下一页', 3], ['上一页', 1]] as const) {
      rerender(view(2))
      screen.getByRole('link', { name: arrow }).focus()
      rerender(view(page))
      const current = screen.getByRole('link', { current: 'page' })
      expect(current).toHaveFocus()
      expect(current).toHaveAttribute('href', '?page=' + page)
    }
  })

  it('bounds large page sets, clamps stale selections and hides trivial navigation', () => {
    const hrefForPage = vi.fn((n: number) => '?page=' + n)
    const view = (count: number) => <Pages page={999999} pageCount={count} hrefForPage={hrefForPage} />
    const { rerender } = render(view(1000000))
    expect(screen.getAllByRole('link')).toHaveLength(5)
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '?page=999999')
    hrefForPage.mockClear()
    rerender(view(2))
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '?page=2')
    expect(hrefForPage).not.toHaveBeenCalledWith(3)
    for (const count of [1, 0, -2, Infinity, 1.5]) {
      rerender(view(count))
      expect(screen.queryByRole('navigation')).toBeNull()
    }
  })
})
