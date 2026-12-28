import { Fragment, createRef, type ComponentProps } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FieldGroup } from '../src/components/field-group.js'
import { ResizablePanelGroup, ResizableHandle, ResizablePanel } from '../src/layout/index.js'
import { divide, fit, percent } from '../src/layout/sizes.js'

describe('resizable layout', () => {
  const m = {length:400,rem:16,em:20,vw:8,vh:5}
  it('separates percentages from pixels, including font and viewport units', () => {
    expect([80,'80','20%','80px','4em','5rem','10vw','16vh'].map(v => percent(v,m,0)))
      .toEqual([20,80,20,20,20,20,20,20])
    expect(percent('bad',m,40)).toBe(40)
  })

  it('distributes free space and keeps constraints valid across adjacent drags', () => {
    const bounds = [20,15,10].map(min => ({min,max:60,threshold:0,snap:[35]}))
    const start = fit([50,undefined,undefined],bounds)
    expect(start).toEqual([50,25,25])
    expect(divide(start,bounds,0,-14,2)).toEqual([35,40,25])
    expect(divide(start,bounds,0,90,0)).toEqual([60,15,25])
    expect(divide(start,bounds,1,-80,0)).toEqual([50,15,35])
    for (let a=0; a<=100; a+=5) for (let b=0; b<=100; b+=5) {
      const fitted = fit([a,b,undefined],bounds)
      expect(fitted.reduce((total,n) => total+n,0)).toBeCloseTo(100)
      expect(fitted.every((n,i) => n+1e-5 >= bounds[i].min && n-1e-5 <= bounds[i].max)).toBe(true)
    }
  })

  it('keeps collapsed panes inert, supports imperative control and differentiates user changes', () => {
    const ref = createRef<{getLayout:() => Record<string,number>; setLayout:(layout:Record<string,number>) => Record<string,number>}>()
    const panel = createRef<{collapse:() => void; expand:() => void; getSize:() => {asPercentage:number;inPixels:number}
      isCollapsed:() => boolean; resize:(size:number|string) => void}>()
    const changed = vi.fn()
    render(<ResizablePanelGroup groupRef={ref} onLayoutChanged={changed}>
      <ResizablePanel id="first" panelRef={panel} defaultSize="40%" minSize="20%" collapsible>列表</ResizablePanel>
      <ResizableHandle aria-label="分隔"/>
      <ResizablePanel id="second">详情</ResizablePanel>
    </ResizablePanelGroup>)
    const handle = screen.getByRole('separator')
    expect(ref.current?.getLayout()).toEqual({first:40,second:60})
    fireEvent.keyDown(handle,{key:'Enter'})
    expect(panel.current?.isCollapsed()).toBe(true)
    expect(screen.getByText('列表')).toHaveAttribute('inert')
    fireEvent.keyDown(handle,{key:'Enter'})
    expect(handle).toHaveAttribute('aria-valuenow','40')
    expect(changed).toHaveBeenLastCalledWith({first:40,second:60},expect.objectContaining({isUserInteraction:true}))
    act(() => { ref.current!.setLayout({first:30,second:70}) })
    expect(handle).toHaveAttribute('aria-valuenow','30')
    expect(changed).toHaveBeenLastCalledWith({first:30,second:70},expect.objectContaining({isUserInteraction:false}))
    act(() => panel.current!.collapse())
    act(() => panel.current!.expand())
    expect(panel.current!.getSize().asPercentage).toBe(30)
  })

  it('keeps each panel’s live fields when keyed fragments change order', () => {
    const pane = (id: string) => <Fragment key={id}>
      <ResizablePanel id={id}><input aria-label={id}/></ResizablePanel>
    </Fragment>
    const layout = (a: string, b: string) => <ResizablePanelGroup>
      {pane(a)}<ResizableHandle/>{pane(b)}
    </ResizablePanelGroup>
    const view = render(layout('photos', 'notes'))
    const field = screen.getByLabelText('notes')
    fireEvent.change(field, {target: {value:'draft'}})
    view.rerender(layout('notes', 'photos'))
    expect(screen.getByLabelText('notes')).toBe(field)
    expect(screen.getByLabelText('photos')).toHaveValue('')
  })

  it('can reopen either collapsed pane using only arrow keys', () => {
    render(<ResizablePanelGroup>
      <ResizablePanel minSize="25%" collapsible>a</ResizablePanel>
      <ResizableHandle />
      <ResizablePanel minSize="20%" collapsible>b</ResizablePanel>
    </ResizablePanelGroup>)
    const handle = screen.getByRole('separator')
    for (const [key,expected] of [['Home','0'],['ArrowRight','25'],['ArrowLeft','0'],
      ['End','100'],['ArrowLeft','80'],['ArrowRight','100']]) {
      fireEvent.keyDown(handle,{key})
      expect(handle).toHaveAttribute('aria-valuenow',expected)
    }
  })

  it('mirrors horizontal arrows in RTL, respects Home/End and stops on disable', () => {
    const split = (props:ComponentProps<typeof ResizablePanelGroup>) =>
      <ResizablePanelGroup {...props}>
        <ResizablePanel minSize="25%">a</ResizablePanel>
        <ResizableHandle style={{direction:'rtl'}}/>
        <ResizablePanel minSize="20%">b</ResizablePanel>
      </ResizablePanelGroup>
    const view = render(split({}))
    const handle = screen.getByRole('separator')
    fireEvent.keyDown(handle,{key:'ArrowLeft'})
    expect(handle).toHaveAttribute('aria-valuenow','55')
    fireEvent.keyDown(handle,{key:'Home'})
    expect(handle).toHaveAttribute('aria-valuenow','25')
    view.rerender(split({orientation:'vertical'}))
    expect(handle).toHaveAttribute('aria-orientation','horizontal')
    fireEvent.keyDown(handle,{key:'End'})
    expect(handle).toHaveAttribute('aria-valuenow','80')
    view.rerender(split({disabled:true}))
    fireEvent.keyDown(handle,{key:'Home'})
    expect(handle).toHaveAttribute('aria-valuenow','80')
  })
})

it('joins fieldset descriptions, provides a real legend and preserves disabled controls', () => {
  const ref = createRef<HTMLFieldSetElement>()
  render(<><p id="outer">内容</p><FieldGroup legend="设置" ref={ref} aria-describedby="outer" disabled
    description="影集描述" error="需要选择影集" orientation="horizontal"><button>提交</button></FieldGroup></>)
  const group = screen.getByRole('group',{name:'设置'})
  expect(group).toBe(ref.current)
  expect(group).toHaveAccessibleDescription('内容 影集描述 需要选择影集')
  expect(screen.getByRole('button')).toBeDisabled()
})
