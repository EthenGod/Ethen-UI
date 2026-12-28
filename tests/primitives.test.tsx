import { createRef, type ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { useUNSAFE_PortalContext } from 'react-aria/PortalProvider'
import { Theme, Sidebar, Toggle, ToggleGroup, Collapsible, Command, Table, Item, Typography, DirectionProvider, useDirection } from '../src/index.js'
import { GlassTheme, GlassDirectionProvider, GlassToggleGroup, useGlassDirection } from '../src/glass/index.js'
import { Heart } from '../src/icons/index.js'
import { mergeRefs } from '../src/lib/react-tools.js'

const options = [{value:'img',label:'照片'}, {value:'vid',label:'视频',disabled:true}, {value:'raw',label:'原图'}]

describe('owned selection controls', () => {
  it('keeps a controlled press pending until accepted, supports cancellation and never submits a form', () => {
    const change = vi.fn(), submit = vi.fn()
    const form = (pressed?:boolean) => <form onSubmit={submit}>
      <Toggle pressed={pressed} onPressedChange={change}>收藏</Toggle>
      <Toggle defaultPressed onClick={e => e.preventDefault()}>锁定</Toggle>
    </form>
    const view = render(form(false))
    const button = screen.getByText('收藏')
    fireEvent.click(button)
    expect(change).toHaveBeenCalledWith(true)
    expect(button).toHaveAttribute('aria-pressed','false')
    view.rerender(form(true))
    expect(button).toHaveAttribute('aria-pressed','true')
    fireEvent.click(screen.getByText('锁定'))
    expect(screen.getByText('锁定')).toHaveAttribute('aria-pressed','true')
    expect(submit).not.toHaveBeenCalled()
  })

  it('moves vertically without changing selection in an optional group and submits enabled selections only', () => {
    const view = render(<form>
      <ToggleGroup label="格式" options={options} name="format" orientation="vertical" defaultValue="img" />
      <ToggleGroup multiple label="多个" options={options} name="multi" defaultValue={['img','vid']} />
    </form>)
    const group = within(screen.getByRole('group',{name:'格式'}))
    const first = group.getByText('照片')
    const last = group.getByText('原图')
    fireEvent.keyDown(first,{key:'ArrowDown'})
    expect(last).toHaveFocus()
    expect(first).toHaveAttribute('aria-pressed','true')
    fireEvent.click(first)
    fireEvent.click(within(screen.getByRole('group',{name:'多个'})).getByText('原图'))
    const data = new FormData(view.container.querySelector('form')!)
    expect(data.has('format')).toBe(false)
    expect(data.getAll('multi')).toEqual(['img','raw'])
  })

  it('restores uncontrolled form values on reset and leaves controlled values intact', async () => {
    const view = render(<form>
      <ToggleGroup label="格式" options={options} name="format" defaultValue="img"/>
      <ToggleGroup label="查看" options={options} name="view" required value="raw"/>
    </form>)
    const form = view.container.querySelector('form')!
    fireEvent.click(within(screen.getByRole('group')).getByText('原图'))
    expect(new FormData(form).get('format')).toBe('raw')
    fireEvent.reset(form)
    await screen.findByRole('button',{name:'照片',pressed:true})
    expect(Array.from(new FormData(form))).toEqual([['format','img'],['view','raw']])
  })

  it('keeps the current view until a manually activated radio is confirmed', () => {
    const change = vi.fn()
    render(<><ToggleGroup label="预览" required activationMode="manual" options={options} onValueChange={change}/>
      <button>离开</button></>)
    const first = screen.getByRole('radio',{name:'照片'})
    const last = screen.getByRole('radio',{name:'原图'})
    fireEvent.keyDown(first,{key:'ArrowRight'})
    expect(last).toHaveFocus()
    expect(last.tabIndex).toBe(0)
    expect(first).toBeChecked()
    expect(change).not.toHaveBeenCalled()
    fireEvent.blur(last,{relatedTarget:screen.getByText('离开')})
    expect(first.tabIndex).toBe(0)
    fireEvent.click(last)
    expect(last).toBeChecked()
    expect(change).toHaveBeenCalledExactlyOnceWith('raw')
  })

  it.each([false,true])('uses the same RTL keyboard and overlay direction in both themes, glass=%s', glass => {
    const Provider = glass ? GlassDirectionProvider : DirectionProvider
    const Group = glass ? GlassToggleGroup : ToggleGroup
    const change = vi.fn()
    function DirectionProbe() {
      const d = (glass ? useGlassDirection : useDirection)()
      const host = useUNSAFE_PortalContext()?.getContainer?.()
      return <output>{d + '/' + host?.getAttribute('dir')}</output>
    }
    const content = <Provider dir="rtl"><DirectionProbe/>
      <Group label="选择视图" required options={[...options,{value:'all',label:'全部'}]} onValueChange={change}/>
      <DirectionProvider dir="ltr"><DirectionProbe/></DirectionProvider>
    </Provider>
    render(glass ? <GlassTheme effects={false}>{content}</GlassTheme> : <Theme>{content}</Theme>)
    expect(screen.getByText('rtl/rtl')).toBeInTheDocument()
    expect(screen.getByText('ltr/ltr')).toBeInTheDocument()
    const first = screen.getByRole('radio',{name:'照片'})
    fireEvent.keyDown(first,{key:'ArrowLeft'})
    const end = screen.getByRole('radio',{name:'原图'})
    expect(end).toHaveFocus()
    expect(end).toHaveAttribute('aria-checked','true')
    fireEvent.click(end)
    expect(change).toHaveBeenCalledExactlyOnceWith('raw')
    fireEvent.keyDown(end,{key:'End'})
    expect(screen.getByRole('radio',{name:'全部'})).toHaveFocus()
  })
})

describe('command, disclosure and navigation', () => {
  const saved = {id:'save',label:'保存',group:'文件',keywords:['commit'],shortcut:'Mod+S'}
  const child = {id:'copy', label:'副本'}
  const entries = [{id:'n',label:'禁用',disabled:true},saved,{id:'more',label:'导出',children:[child]}]

  it('filters groups, respects IME and bypasses disabled options in visual order', () => {
    const select = vi.fn(), dismiss = vi.fn()
    render(<Command label="操作" items={entries} onSelect={select} onDismiss={dismiss} />)
    const input = screen.getByRole('combobox')
    fireEvent.keyDown(input,{key:'Enter',isComposing:true})
    fireEvent.click(screen.getByRole('option',{name:'禁用'}))
    expect(select).not.toHaveBeenCalled()
    fireEvent.change(input,{target:{value:'文件 commit'}})
    expect(screen.getAllByRole('option')).toHaveLength(1)
    fireEvent.keyDown(input,{key:'Enter'})
    expect(select).toHaveBeenCalledWith(saved)
    fireEvent.keyDown(input,{key:'Escape'})
    expect(input).toHaveValue('')
    expect(dismiss).not.toHaveBeenCalled()
    fireEvent.keyDown(input,{key:'s',metaKey:true})
    fireEvent.keyDown(input,{key:'s',metaKey:true,repeat:true})
    expect(select).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(input,{key:'Escape'})
    expect(dismiss).toHaveBeenCalledTimes(1)
  })

  it('reads nested declarative groups and normalizes full-width keyboard input', () => {
    const choose = vi.fn()
    render(<Command label="查找" onSelect={choose}>
      <Command.Group label="管理"><Command.Item id="export" label="导出" keywords={['export']}>
        <Command.Item id="pdf" label="PDF"/>
      </Command.Item></Command.Group>
    </Command>)
    const field = screen.getByRole('combobox')
    fireEvent.change(field,{target:{value:'ＥＸＰＯＲＴ'}})
    expect(screen.getByRole('group',{name:'管理'})).toBeInTheDocument()
    fireEvent.keyDown(field,{key:'Enter'})
    fireEvent.keyDown(field,{key:'Enter'})
    expect(choose).toHaveBeenCalledWith(expect.objectContaining({id:'pdf'}))
  })

  it('returns to the previous query and rejects stale subcommands', () => {
    const select = vi.fn()
    const view = render(<Command label="编辑" items={entries} onSelect={select}/>)
    const field = screen.getByRole('combobox')
    fireEvent.change(field,{target:{value:'导出'}})
    fireEvent.keyDown(field,{key:'Enter'})
    expect(field).toHaveAccessibleName('导出')
    expect(field).toHaveValue('')
    fireEvent.keyDown(field,{key:'Enter'})
    expect(select).toHaveBeenCalledWith(child)
    fireEvent.keyDown(field,{key:'Backspace'})
    expect(field).toHaveValue('导出')
    fireEvent.keyDown(field,{key:'Enter'})
    view.rerender(<Command label="编辑" items={[saved]} onSelect={select}/>)
    expect(field).toHaveAccessibleName('编辑')
    expect(field).not.toHaveAttribute('aria-activedescendant')
    fireEvent.keyDown(field,{key:'Enter'})
    expect(select).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('无匹配命令')
  })

  it('renders inert on the server and restores focus and field identity when collapsed', () => {
    const panel = (open:boolean) => <Collapsible trigger={shown => shown ? '收起' : '展开'} open={open}>
      <input defaultValue="山野" />
    </Collapsible>
    expect(renderToString(panel(false))).toContain('inert=""')
    const view = render(panel(true))
    const field = screen.getByDisplayValue('山野')
    field.focus()
    view.rerender(panel(false))
    expect(screen.getByRole('button')).toHaveFocus()
    expect(field.closest('[inert]')).toHaveAttribute('aria-hidden','true')
    view.rerender(panel(true))
    expect(screen.getByRole('textbox')).toBe(field)
  })

  it('never exposes a disabled branch through an active descendant', () => {
    const sidebar = (disabled: boolean) => <Sidebar activeItem="coast" label="影集"
      items={[{id:'all',label:'所有',disabled,children:[{id:'coast',label:'海岸',href:'/coast'}]}]}/>
    const view = render(sidebar(false))
    expect(screen.getByRole('link',{name:'海岸'})).toBeInTheDocument()
    view.rerender(sidebar(true))
    expect(screen.getByRole('button',{name:'所有'})).toHaveAttribute('aria-expanded','false')
    expect(screen.queryByRole('link',{name:'海岸'})).toBeNull()
    view.rerender(sidebar(false))
    expect(screen.getByRole('link',{name:'海岸'})).toBeInTheDocument()
  })

  it('exposes the active path, remembers the collapsed rail and lets a nested item reopen it', () => {
    const navigate = vi.fn()
    const sidebar = <Sidebar storageKey="test.rail" activeItem="coast" label="影集" onNavigate={navigate}
      items={[{id:'all',label:'所有',children:[{id:'coast',label:'海岸'}]}]}/>
    const first = render(sidebar)
    expect(screen.getByRole('button',{name:'海岸'})).toHaveAttribute('aria-current','page')
    fireEvent.click(screen.getByLabelText('折叠侧栏'))
    first.unmount()
    render(sidebar)
    expect(screen.getByLabelText('展开侧栏')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('所有'))
    fireEvent.click(screen.getByRole('button',{name:'海岸'}))
    expect(navigate).toHaveBeenCalledWith('coast')
    localStorage.removeItem('test.rail')
  })
})

it('preserves native table structure, item slots, safe text and SVG stroke scale', () => {
  const table = createRef<HTMLTableElement>()
  const media:ReactNode = <Heart size={12} strokeWidth={2} absoluteStrokeWidth />
  render(<><Item title="山野" media={media} actions={<button>收藏</button>} description="18 张"/>
    <Table ref={table}><Table.Caption>汇总</Table.Caption>
      <Table.Header><Table.Row><Table.Head scope="col">名称</Table.Head></Table.Row></Table.Header>
      <Table.Body><Table.Row><Table.Cell>海岸</Table.Cell></Table.Row></Table.Body>
      <Table.Footer><Table.Row><Table.Cell>总计</Table.Cell></Table.Row></Table.Footer>
    </Table>
    <Typography reading><blockquote>{'<script>text</script>'}</blockquote></Typography></>)
  expect(screen.getByRole('table',{name:'汇总'})).toBe(table.current)
  expect(table.current?.tFoot?.rows).toHaveLength(1)
  expect(screen.getByRole('columnheader')).toHaveAttribute('scope','col')
  expect(screen.getByRole('article').querySelector('script')).toBeNull()
  expect(screen.getByText('山野').closest('.eu-item')?.querySelector('svg')).toHaveAttribute('stroke-width','4')
})

it('tears down both React 19 and legacy refs exactly once', () => {
  const cleanup = vi.fn(), attach = vi.fn(() => cleanup), legacy = vi.fn()
  const object = createRef<HTMLDivElement>()
  const view = render(<div ref={mergeRefs<HTMLDivElement>(object,attach,legacy)}/>)
  expect(object.current).toBeInstanceOf(HTMLDivElement)
  view.unmount()
  expect(object.current).toBeNull()
  expect(cleanup).toHaveBeenCalledTimes(1)
  expect(attach).toHaveBeenCalledTimes(1)
  expect(legacy).toHaveBeenLastCalledWith(null)
})
