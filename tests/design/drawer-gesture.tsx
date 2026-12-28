import { useEffect, useRef, useState } from 'react'
import { mergeRefs } from '../../src/lib/react-tools.js'
import { Drawer, type Drawer as DrawerAPI } from '../../src/index.js'

export function DrawerGesture({ placement }: { placement: DrawerAPI['ContentProps']['placement'] }) {
  const [open, setOpen] = useState(false)
  const [dismissable, setDismissable] = useState(true)
  const [behavior, setBehavior] = useState('close')
  const [closeRequests, countClose] = useState(0)
  const reopen = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (reopen.current !== null) clearTimeout(reopen.current) }, [])

  function changeOpen(next: boolean) {
    if (!next) countClose(count => count + 1)
    if (!next && behavior === 'veto') return
    setOpen(next)
    if (next) setDismissable(true)
    if (!next && behavior === 'reopen') reopen.current = setTimeout(() => setOpen(true), 90)
  }

  return <div className="eu-review-frame eu-review-grid" data-close-requests={closeRequests}>
    <label>关闭行为 <select value={behavior} onChange={event => setBehavior(event.target.value)}>
      <option value="close">正常收起</option>
      <option value="reopen">退场途中重开</option>
      <option value="veto">保留打开</option>
      <option value="lock">拖动途中禁用</option>
    </select></label>
    <Drawer isOpen={open} onOpenChange={changeOpen}><Drawer.Trigger>打开抽屉</Drawer.Trigger>
      <Drawer.Backdrop isDismissable={dismissable}><Drawer.Content placement={placement}>
        <Drawer.Dialog style={{ transform: 'rotate(0deg)' }} render={attributes => <section {...attributes}
          ref={mergeRefs(attributes.ref, element => { if (element) element.dataset.consumerRef = 'attached' })}
          onPointerDown={event => {
            event.currentTarget.dataset.consumerPointer = event.pointerType
            attributes.onPointerDown?.(event)
          }}
          onPointerMove={event => {
            attributes.onPointerMove?.(event)
            if (behavior === 'lock' && event.currentTarget.hasPointerCapture(event.pointerId)) setDismissable(false)
          }}
          onPointerCancel={event => {
            event.currentTarget.dataset.consumerCancel = event.pointerType
            attributes.onPointerCancel?.(event)
          }} />}>
          <Drawer.Header><Drawer.Heading>抽屉手势</Drawer.Heading></Drawer.Header>
          <Drawer.Body>从标题向窗口边缘拖动。</Drawer.Body>
          <Drawer.Footer><Drawer.CloseTrigger aria-label="关闭抽屉" /></Drawer.Footer>
        </Drawer.Dialog>
      </Drawer.Content></Drawer.Backdrop>
    </Drawer>
  </div>
}
