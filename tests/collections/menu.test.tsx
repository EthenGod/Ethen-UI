import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createPortal } from 'react-dom'
import userEvent from '@testing-library/user-event'
import { ActionMenu, Button, ContextMenu } from '../../src/index.js'
import { GlassActionMenu, GlassButton, GlassContextMenu } from '../../src/glass/index.js'

const actions = [{ id: 'edit', label: '编辑', isDisabled: true }, { id: 'save', label: '保存' }]

for (const [name, Menu, Trigger, Context] of [
  ['default', ActionMenu, Button, ContextMenu],
  ['glass', GlassActionMenu, GlassButton, GlassContextMenu],
] as const) describe(name + ' menu', () => {
  it.each([false, true])('waits for the replacement exit and respects reopening (%s)', async reopen => {
    const change = vi.fn()
    const menu = (open: boolean, items = actions) => <Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>}
      isOpen={open} onOpenChange={change} onAction={vi.fn()} />
    const view = render(menu(true))
    const popup = (await screen.findByRole('menu')).closest<HTMLElement>('.eu-collection-popup')!
    act(() => screen.getByRole('menuitem', { name: '保存' }).focus())
    let cancel!: () => void, finish!: () => void
    const original = new Promise<void>((_, reject) => { cancel = () => reject(new Error('replaced')) })
    const replacement = new Promise<void>(resolve => { finish = resolve })
    let active = [original]
    Object.defineProperty(popup, 'getAnimations', { value: () => popup.hasAttribute('data-exiting')
      ? active.map(finished => ({ playState: 'running', finished })) : [] })
    view.rerender(menu(false))
    expect(popup).toHaveAttribute('data-exiting')
    active = [replacement]
    await act(async () => cancel())
    expect(popup).toBeInTheDocument()
    // A replacement menu cannot restore focus to the detached command.
    if (reopen) view.rerender(menu(true, [{ id: 'share', label: '分享' }]))
    active = []
    await act(async () => finish())
    if (reopen) {
      expect(popup).not.toHaveAttribute('data-exiting')
      expect(screen.getByRole('menu').closest('.eu-collection-popup')).toBe(popup)
      await waitFor(() => expect(screen.getByRole('menu')).toContainElement(document.activeElement as HTMLElement))
      view.rerender(menu(false))
    }
    await waitFor(() => expect(popup).not.toBeInTheDocument())
    expect(change).not.toHaveBeenCalled()
  })

  it('keeps an empty menu closed and requires a fresh press after a refill', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    const change = vi.fn()
    const menu = (items: typeof actions) => <Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>}
      onAction={choose} onOpenChange={change} />
    const view = render(menu([]))
    const trigger = screen.getByRole('button')
    trigger.focus()
    await user.keyboard('{ArrowDown}')
    expect(trigger).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(change).not.toHaveBeenCalled()
    view.rerender(menu(actions))
    expect(trigger).not.toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '保存' })).toHaveFocus())
    view.rerender(menu([]))
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(change.mock.calls).toEqual([[true], [false]])
    view.rerender(menu(actions))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(choose).not.toHaveBeenCalled()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
  })

  it('notifies a controlled owner only when a visible menu empties', async () => {
    const choose = vi.fn()
    const change = vi.fn()
    const menu = (items: typeof actions, open = true) => <Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>}
      isOpen={open} onOpenChange={change} onAction={choose} />
    const view = render(menu([]))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(change).not.toHaveBeenCalled()
    view.rerender(menu(actions))
    await screen.findByRole('menu')
    view.rerender(menu([]))
    view.rerender(menu([]))
    expect(change).toHaveBeenCalledExactlyOnceWith(false)
    expect(screen.queryByRole('menu')).toBeNull()
    view.rerender(menu(actions))
    await screen.findByRole('menu')
    view.rerender(menu([], false))
    expect(change).toHaveBeenCalledTimes(1)
    expect(choose).not.toHaveBeenCalled()
  })

  it('requests one close if acting empties a controlled menu', async () => {
    const user = userEvent.setup()
    const visibility = vi.fn()
    function Host() {
      const [items, setItems] = useState(actions)
      return <Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>}
        isOpen onOpenChange={visibility} onAction={() => setItems([])} />
    }
    render(<Host />)
    await user.click(await screen.findByRole('menuitem', { name: '保存' }))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(visibility).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('releases context focus and leaves an empty target to the native menu', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    const menu = (items: typeof actions) => <Context label="文件操作" items={items} onAction={choose}>文件</Context>
    const view = render(menu(actions))
    const target = screen.getByRole('group')
    target.focus()
    await user.keyboard('{Shift>}{F10}{/Shift}')
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '保存' })).toHaveFocus())
    view.rerender(menu([]))
    await waitFor(() => expect(target).toHaveFocus())
    expect(fireEvent.contextMenu(target)).toBe(true)
    view.rerender(menu(actions))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(choose).not.toHaveBeenCalled()
  })

  it('skips disabled commands and submits just once', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    screen.getByRole('button').focus()
    await user.keyboard('{ArrowDown}')
    const save = await screen.findByRole('menuitem', { name: '保存' })
    await waitFor(() => expect(save).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
    await waitFor(() => expect(screen.getByRole('button')).toHaveFocus())
  })

  it.each(['trigger', 'context'])('keeps the active %s command live across background refreshes', async type => {
    const user = userEvent.setup()
    const old = vi.fn(), current = vi.fn()
    const items = [{ id: 'save', label: '保存', icon: null as React.ReactNode, destructive: false },
      { id: 'edit', label: '编辑', isDisabled: false }]
    const menu = (caption: string, onAction: typeof current) => type === 'trigger' ?
      <Menu label="文件操作" items={items} trigger={<Trigger>{caption}</Trigger>} onAction={onAction} /> :
      <Context label="文件操作" items={items} onAction={onAction}>{caption}</Context>
    const view = render(menu('文件', old))
    const trigger = screen.getByText('文件').closest<HTMLElement>('button, [role=group]')!
    trigger.focus()
    await user.keyboard(type === 'trigger' ? '{ArrowDown}' : '{Shift>}{F10}{/Shift}')
    const save = await screen.findByRole('menuitem', { name: '保存' })
    await waitFor(() => expect(save).toHaveFocus())
    view.rerender(menu('新文件', current))
    expect(trigger).toHaveTextContent('新文件')
    expect(save).toHaveFocus()
    items[0].label = '另存为'
    items[0].icon = <i data-testid="disk" />
    items[0].destructive = true
    items[1].isDisabled = true
    view.rerender(menu('新文件', current))
    expect(await screen.findByRole('menuitem', { name: '另存为' })).toBe(save)
    expect(save).toHaveFocus()
    expect(save).toHaveAttribute('data-destructive')
    expect(save).toContainElement(screen.getByTestId('disk'))
    const edit = screen.getByRole('menuitem', { name: '编辑' })
    expect(edit).toHaveAttribute('aria-disabled', 'true')
    expect(edit.querySelector('.eu-command-content > [aria-hidden=true]')).not.toBeNull()
    // An icon can change independently of the label and action. Replacing
    // the last icon also removes the alignment slot from the other rows.
    items[0].icon = <i data-testid="cloud" />
    view.rerender(menu('新文件', current))
    expect(save).toContainElement(screen.getByTestId('cloud'))
    expect(screen.queryByTestId('disk')).toBeNull()
    items[0].icon = null
    view.rerender(menu('新文件', current))
    expect(edit.querySelector('.eu-command-content > [aria-hidden=true]')).toBeNull()
    items.pop()
    view.rerender(menu('新文件', current))
    expect(screen.getAllByRole('menuitem')).toEqual([save])
    expect(save).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(old).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith('save')
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('keeps keyboard navigation keyed to the latest command order and availability', async () => {
    const user = userEvent.setup()
    const choose = vi.fn()
    const items = [{ id: 'edit', label: '编辑' }, { id: 'save', label: '保存', isDisabled: false },
      { id: 'copy', label: '复制' }]
    const menu = () => <Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>} onAction={choose} />
    const view = render(menu())
    screen.getByRole('button').focus()
    await user.keyboard('{ArrowDown}')
    const edit = await screen.findByRole('menuitem', { name: '编辑' })
    await waitFor(() => expect(edit).toHaveFocus())
    items.reverse()
    view.rerender(menu())
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['复制', '保存', '编辑'])
    expect(edit).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    const save = screen.getByRole('menuitem', { name: '保存' })
    expect(save).toHaveFocus()
    items[1].isDisabled = true
    view.rerender(menu())
    expect(save).toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{Enter}')
    expect(choose).not.toHaveBeenCalled()
    await user.keyboard('{Home}{Enter}')
    expect(choose).toHaveBeenCalledExactlyOnceWith('copy')
  })

  it('keeps the last visible label and icon on exit when a host edits records in place', async () => {
    const items = [{ id: 'save', label: '收藏', icon: <i data-testid="star" /> }]
    const menu = (open: boolean) => <Menu label="照片操作" items={items} trigger={<Trigger>照片</Trigger>}
      isOpen={open} onAction={vi.fn()} />
    const view = render(menu(true))
    const popup = (await screen.findByRole('menu')).closest<HTMLElement>('.eu-collection-popup')!
    let finish!: () => void
    const finished = new Promise<void>(resolve => { finish = resolve })
    Object.defineProperty(popup, 'getAnimations', { value: () => popup.hasAttribute('data-exiting')
      ? [{ playState: 'running', finished }] : [] })
    items[0].label = '取消收藏'
    items[0].icon = <i data-testid="unstar" />
    view.rerender(menu(false))
    expect(popup).toHaveAttribute('data-exiting')
    expect(popup.querySelector('[role=menuitem]')?.textContent).toBe('收藏')
    expect(popup).toContainElement(screen.getByTestId('star'))
    view.rerender(menu(true))
    await act(async () => finish())
    const updated = await screen.findByRole('menuitem', { name: '取消收藏' })
    expect(updated).toBeVisible()
    expect(updated).toContainElement(screen.getByTestId('unstar'))
  })

  it('moves to the first and last command without queuing a native scroll', async () => {
    const user = userEvent.setup()
    const items = [...actions, { id: 'copy', label: '复制' }]
    const choose = vi.fn()
    render(<Menu label="文件操作" items={items} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    screen.getByRole('button').focus()
    await user.keyboard('{ArrowDown}')
    const first = await screen.findByRole('menuitem', { name: '保存' })
    const last = screen.getByRole('menuitem', { name: '复制' })
    await waitFor(() => expect(first).toHaveFocus())
    expect(fireEvent.keyDown(first, { key: 'End' })).toBe(false)
    await waitFor(() => expect(last).toHaveFocus())
    expect(fireEvent.keyDown(last, { key: 'Home' })).toBe(false)
    await waitFor(() => expect(first).toHaveFocus())
    expect(choose).not.toHaveBeenCalled()
  })

  it.each([0, 1])('does not activate a command after a window exit with buttons=%i', async buttons => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    const pointer = { isPrimary: true, pointerType: 'mouse', pointerId: 1, buttons: 1, clientY: 12 }
    fireEvent.pointerMove(item, pointer)
    expect(item).toHaveAttribute('data-held')
    fireEvent.pointerMove(document, { ...pointer, buttons, clientY: -86 })
    fireEvent.pointerMove(item, pointer)
    expect(item).not.toHaveAttribute('data-held')
    fireEvent.pointerUp(item, { ...pointer, buttons: 0 })
    expect(choose).not.toHaveBeenCalled()
  })

  it.each(['blur', 'cancel', 'right click'])('allows a fresh virtual click after %s without a new pointerdown', async reason => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    const pointer = { isPrimary: true, pointerId: 1, pointerType: 'mouse' }
    if (reason === 'blur') fireEvent.blur(window)
    else if (reason === 'cancel') fireEvent.pointerCancel(item, pointer)
    else {
      fireEvent.pointerDown(item, { ...pointer, button: 2, buttons: 2 })
      fireEvent.pointerUp(item, { ...pointer, button: 2, buttons: 0 })
    }
    fireEvent.click(item, { detail: 0 })
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
  })

  it('restores command activation on a fresh press after a cancelled drag', async () => {
    const choose = vi.fn()
    render(<Menu label="文件操作" items={actions} trigger={<Trigger>文件</Trigger>} onAction={choose} />)
    await userEvent.click(screen.getByRole('button'))
    const item = await screen.findByRole('menuitem', { name: '保存' })
    fireEvent.pointerCancel(item, { isPrimary: true, pointerId: 1, pointerType: 'mouse' })
    await userEvent.click(item)
    expect(choose).toHaveBeenCalledExactlyOnceWith('save')
  })

  it('preserves editing menus inside context targets', () => {
    render(<Context label="操作" items={actions} onAction={vi.fn()}><input aria-label="名称" /></Context>)
    expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('leaves unrelated portals outside the context target alone', () => {
    render(<Context label="操作" items={actions} onAction={vi.fn()}>
      {createPortal(<button type="button">其他浮层</button>, document.body)}
    </Context>)
    expect(fireEvent.contextMenu(screen.getByRole('button', { name: '其他浮层' }))).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('keeps the context anchor on the scrolled and scaled target after a second right click in the menu', async () => {
    const { container } = render(<Context label="操作" items={actions} onAction={vi.fn()}>正文</Context>)
    const target = screen.getByRole('group', { name: '操作' })
    // A 200×100 scrollport with a two-pixel border, painted at 1.5×.
    Object.defineProperties(target, {
      offsetWidth: { value: 204 }, offsetHeight: { value: 104 },
      clientWidth: { value: 200 }, clientHeight: { value: 100 },
      clientLeft: { value: 2 }, clientTop: { value: 2 },
      scrollLeft: { value: 40 }, scrollTop: { value: 80 },
    })
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(new DOMRect(12, 18, 306, 156))
    fireEvent.contextMenu(target, { clientX: 90, clientY: 54 })
    const anchor = container.querySelector('.eu-context-point')
    expect(anchor).toHaveStyle({ left: '90px', top: '102px' })
    const save = await screen.findByRole('menuitem', { name: '保存' })
    expect(fireEvent.contextMenu(save, { clientX: 112, clientY: 106 })).toBe(false)
    expect(anchor).toHaveStyle({ left: '90px', top: '102px' })
  })
})
