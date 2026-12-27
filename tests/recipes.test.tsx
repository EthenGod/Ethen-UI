import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Field } from '../src/components/index.js'
import { AppShell, DataListPage, DetailDrawer, SettingsPage } from '../src/recipes/index.js'
import { Theme } from '../src/theme.js'

describe('SettingsPage', () => {
  it('keeps edited values after a failed save and resets only through the caller', async () => {
    const user = userEvent.setup()
    const save = vi.fn()
    function Example() {
      const [name, setName] = useState('原来的名称')
      const [error, setError] = useState('')
      return <SettingsPage title="项目设置" dirty={name !== '原来的名称'} pending={false}
        onSave={event => { save(new FormData(event.currentTarget).get('project')); setError('服务暂时不可用，请重试。') }}
        onReset={() => { setName('原来的名称'); setError('') }} saveError={error}>
        <Field label="项目名称" name="project" value={name} onValueChange={setName} />
      </SettingsPage>
    }
    render(<Example />)
    expect(screen.getByRole('button', { name: '保存设置' })).toBeDisabled()
    const input = screen.getByRole('textbox', { name: '项目名称' })
    await user.clear(input)
    await user.type(input, '新项目')
    await user.click(screen.getByRole('button', { name: '保存设置' }))
    expect(save).toHaveBeenCalledExactlyOnceWith('新项目')
    expect(screen.getByRole('alert')).toHaveTextContent('服务暂时不可用')
    expect(screen.getByRole('status')).toHaveTextContent('保存失败')
    expect(input.closest('form')).toHaveAccessibleDescription('保存失败')
    expect(input).toHaveValue('新项目')
    expect(screen.getByRole('button', { name: '保存设置' })).not.toBeDisabled()
    await user.click(screen.getByRole('button', { name: '重置' }))
    expect(input).toHaveValue('原来的名称')
    expect(screen.getByRole('status')).toHaveTextContent('已同步')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '保存设置' })).toBeDisabled()
  })

  it('prevents duplicate save and reset actions while a request is pending', async () => {
    const user = userEvent.setup()
    const save = vi.fn()
    const reset = vi.fn()
    render(<SettingsPage title="项目设置" dirty pending onSave={save} onReset={reset}><Field label="名称" defaultValue="保留草稿" /></SettingsPage>)
    await user.click(screen.getByRole('button', { name: '保存中…' }))
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: '重置' }))
    expect(save).not.toHaveBeenCalled()
    expect(reset).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: '名称' })).toHaveValue('保留草稿')
  })
})

const items = [{ id: 'alpha', title: 'Alpha 面板', status: 'ready' }, { id: 'beta', title: 'Beta 草稿', status: 'draft' }]

describe('DataListPage', () => {
  it('displays and submits the updated title when a new items array reuses the row object', async () => {
    const user = userEvent.setup()
    const row = { id: 'forest', title: 'Forest' }
    const records = [row]
    const titleOf = (record: typeof row) => record.title
    const submitTitle = vi.fn()
    const props = {
      title: '资源', search: '', selectedKey: row.id,
      getKey: (record: typeof row) => record.id, getSearchText: titleOf, renderItem: titleOf,
      onSearchChange: vi.fn(), onSelect: (record: typeof row) => submitTitle(record.title),
    }
    const { rerender } = render(<DataListPage {...props} items={records} />)
    expect(screen.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-current', 'true')

    row.title = 'Live grove'
    rerender(<DataListPage {...props} items={[...records]} />)
    const updated = screen.getByRole('button', { name: 'Live grove' })
    expect(updated).toHaveTextContent('Live grove')
    await user.click(updated)
    expect(submitTitle).toHaveBeenCalledExactlyOnceWith('Live grove')
  })

  it('distinguishes an empty collection from a search without matches', () => {
    const props = { title: '资源', items: [] as typeof items, getKey: (item: typeof items[number]) => item.id,
      getSearchText: (item: typeof items[number]) => item.title, renderItem: (item: typeof items[number]) => item.title,
      onSearchChange: vi.fn(), onSelect: vi.fn() }
    const { container, rerender } = render(<DataListPage {...props} search="" />)
    const glyph = () => container.querySelector('.eu-empty-state__icon svg')
    expect(glyph()).toHaveAttribute('data-eu-icon-entry', 'empty-inbox')
    rerender(<DataListPage {...props} search="不存在" />)
    expect(glyph()).toHaveAttribute('data-eu-icon-entry', 'empty-search')
  })

  it('combines controlled search and filtering, then clears both from the empty state', async () => {
    const user = userEvent.setup()
    const selected = vi.fn()
    function Example() {
      const [search, setSearch] = useState('')
      const [filter, setFilter] = useState('all')
      const [selectedKey, setSelectedKey] = useState<string | null>(null)
      return <DataListPage title="资源" items={items} getKey={item => item.id} getSearchText={item => item.title}
        renderItem={item => item.title} search={search} onSearchChange={setSearch} selectedKey={selectedKey}
        onSelect={item => { selected(item); setSelectedKey(item.id) }}
        filter={{ value: filter, onChange: setFilter, getValue: item => item.status, options: [{ id: 'all', label: '全部' }, { id: 'ready', label: '已就绪' }, { id: 'draft', label: '草稿' }] }} />
    }
    render(<Example />)
    const input = screen.getByRole('searchbox', { name: '搜索资源' })
    await user.type(input, 'BETA')
    expect(screen.queryByRole('button', { name: 'Alpha 面板' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Beta 草稿' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /筛选状态/ }))
    await user.click(await screen.findByRole('option', { name: '已就绪' }))
    expect(screen.getByText('没有匹配结果')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(input).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Alpha 面板' })).toBeInTheDocument()
    expect(screen.getByText('显示 2 项，共 2 项')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Beta 草稿' }))
    expect(selected).toHaveBeenCalledExactlyOnceWith(items[1])
    expect(screen.getByRole('button', { name: 'Beta 草稿' })).toHaveAttribute('aria-current', 'true')
  })

  it('keeps a usable keyed row focused during refresh and selects its latest content', async () => {
    const user = userEvent.setup()
    const props = { title: '资源', getKey: (item: typeof items[number]) => item.id,
      getSearchText: (item: typeof items[number]) => item.title, renderItem: (item: typeof items[number]) => item.title,
      search: 'Alpha', selectedKey: 'alpha', onSearchChange: vi.fn(), onSelect: vi.fn() }
    const { container, rerender } = render(<DataListPage {...props} items={items} />)
    const row = screen.getByRole('button', { name: 'Alpha 面板' })
    row.focus()
    rerender(<DataListPage {...props} items={items} refreshing />)
    expect(row).toHaveFocus()
    expect(row).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('正在更新')
    expect(container.querySelector('.eu-data-results')).toHaveAttribute('aria-busy', 'true')
    await user.keyboard('{Enter}')
    expect(props.onSelect).toHaveBeenCalledWith(items[0])
    const next = { ...items[0], title: 'Alpha 资料' }
    rerender(<DataListPage {...props} items={[items[1], next]} />)
    expect(screen.getByRole('button', { name: next.title })).toBe(row)
    expect(row).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('显示 1 项，共 2 项')
    expect(container.querySelector('.eu-data-results')).toHaveAttribute('aria-busy', 'false')
    await user.keyboard('{Enter}')
    expect(props.onSelect).toHaveBeenLastCalledWith(next)
    rerender(<DataListPage {...props} refreshing items={[]} />)
    expect(screen.getByText('正在加载…')).toBeInTheDocument()
    expect(row).not.toBeInTheDocument()
    rerender(<DataListPage {...props} refreshing items={items} loading />)
    expect(screen.getByText('正在加载…')).toBeInTheDocument()
    rerender(<DataListPage {...props} refreshing items={items} error="连接失败" />)
    expect(screen.getByRole('alert')).toHaveTextContent('连接失败')
    expect(screen.queryByText('Alpha 面板')).toBeNull()
    expect(container.querySelector('.eu-data-results')).toHaveAttribute('aria-busy', 'false')
  })

  it('replaces stale rows with loading or failure states and exposes a retry action', async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    const props = { title: '资源', items, getKey: (item: typeof items[number]) => item.id, getSearchText: (item: typeof items[number]) => item.title, renderItem: (item: typeof items[number]) => item.title, search: 'Alpha', onSearchChange: vi.fn(), onSelect: vi.fn() }
    const { rerender } = render(<DataListPage {...props} loading />)
    expect(screen.queryByRole('button', { name: 'Alpha 面板' })).not.toBeInTheDocument()
    expect(screen.getByText('正在加载…')).toBeInTheDocument()
    rerender(<DataListPage {...props} error="连接失败" onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('连接失败')
    expect(screen.getByRole('searchbox', { name: '搜索资源' })).toHaveValue('Alpha')
    await user.click(screen.getByRole('button', { name: '重试' }))
    expect(retry).toHaveBeenCalledTimes(1)
  })
})

describe('DetailDrawer', () => {
  it('inherits the nearest theme and restores focus when dismissed with Escape', async () => {
    const user = userEvent.setup()
    function Example() {
      const [open, setOpen] = useState(false)
      return <Theme mode="dark" accent="teal"><Button onPress={() => setOpen(true)}>查看资源</Button><DetailDrawer open={open} onOpenChange={setOpen} title="资源详情" description="来自列表的补充信息"><Field label="备注" defaultValue="保持上下文" /></DetailDrawer></Theme>
    }
    render(<Example />)
    const trigger = screen.getByRole('button', { name: '查看资源' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: '资源详情' })
    expect(dialog).toHaveAccessibleDescription('来自列表的补充信息')
    expect(dialog.closest('[data-eu-mode]')).toHaveAttribute('data-eu-mode', 'dark')
    expect(dialog.closest('[data-eu-accent]')).toHaveAttribute('data-eu-accent', 'teal')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})

describe('AppShell mobile navigation', () => {
  function mockMobileWidth() {
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: query === '(max-width: 900px)', media: query, onchange: null, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }))
  }

  it('keeps keyboard navigation after removing a focused item without reclaiming an editor', async () => {
    mockMobileWidth()
    const user = userEvent.setup()
    const navigate = vi.fn()
    const items = [{ id: 'photos', label: '相册' }, { id: 'team', label: '共享', badge: 0 }]
    const shell = (start: number) => (
      <AppShell brand="Ethen UI" items={items.slice(start)} activeItem="photos" onNavigate={navigate}>
        <input aria-label="标题" />
      </AppShell>
    )
    const { rerender } = render(shell(0))
    const toggle = screen.getByRole('button', { name: '展开导航' })
    await user.click(toggle)
    expect(screen.getByRole('button', { name: '相册' })).toHaveFocus()
    rerender(shell(1))
    expect(screen.getByRole('button', { name: /^共享\s*0$/ })).toHaveFocus()
    expect(screen.getByText('0')).toHaveClass('eu-app-nav-badge')
    rerender(shell(2))
    expect(toggle).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    rerender(shell(0))
    await user.click(toggle)
    const editor = screen.getByRole('textbox', { name: '标题' })
    await user.type(editor, '草稿')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    rerender(shell(2))
    expect(editor).toHaveFocus()
    expect(editor).toHaveValue('草稿')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('aligns below an edited header without ResizeObserver and stops when dismissed', async () => {
    mockMobileWidth()
    const { ResizeObserver } = window
    vi.stubGlobal('ResizeObserver', undefined)
    try {
      const user = userEvent.setup()
      const shell = (header: string) => (
        <AppShell brand="Ethen UI" items={[{ id: 'overview', label: '总览' }]} activeItem="overview"
          onNavigate={vi.fn()} header={<h1>{header}</h1>}>主要内容</AppShell>
      )
      const { rerender } = render(shell('项目'))
      const measure = vi.spyOn(screen.getByRole('banner'), 'getBoundingClientRect')
      measure.mockReturnValue(new DOMRect(0, 0, 360, 56))
      const toggle = screen.getByRole('button', { name: '展开导航' })
      await user.click(toggle)
      const sidebar = screen.getByRole('complementary')
      expect(sidebar.style.getPropertyValue('--eu-nav-top')).toBe('56px')
      measure.mockReturnValue(new DOMRect(0, 0, 360, 88))
      rerender(shell('新的项目名称换行后占两行'))
      await waitFor(() => expect(sidebar.style.getPropertyValue('--eu-nav-top')).toBe('88px'))
      expect(screen.getByRole('button', { name: '总览' })).toHaveFocus()
      await user.keyboard('{Escape}')
      expect(toggle).toHaveFocus()
      measure.mockClear()
      rerender(shell('项目'))
      window.dispatchEvent(new Event('resize'))
      await Promise.resolve()
      expect(measure).not.toHaveBeenCalled()
    } finally { vi.stubGlobal('ResizeObserver', ResizeObserver) }
  })

  it('moves focus into opened navigation and restores it when Escape closes the menu', async () => {
    mockMobileWidth()
    const user = userEvent.setup()
    render(<AppShell brand="Ethen UI" items={[{ id: 'overview', label: '总览' }, { id: 'settings', label: '设置' }]} activeItem="overview" onNavigate={vi.fn()}><p>主要内容</p></AppShell>)
    const toggle = screen.getByRole('button', { name: '展开导航' })
    await user.click(toggle)
    const current = screen.getByRole('button', { name: '总览' })
    expect(current).toHaveFocus()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    // Returning to the toggle while the disclosure is open must still allow immediate dismissal.
    toggle.focus()
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    await user.keyboard(' ')
    expect(current).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    expect(screen.getByRole('navigation', { name: '主导航', hidden: true }).closest('aside')).toHaveAttribute('inert')
  })
})
