import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button, DialogPanel, Popover, SelectField, Theme } from '../src/index.js'
import { GlassDialog, GlassTheme } from '../src/glass/index.js'

function InitialDialog({ kind }: { kind: string }) {
  const [open, setOpen] = useState(true)
  const field = <input aria-label="标题" />
  const trigger = <button onClick={() => setOpen(true)}>打开</button>
  const props = { open, onOpenChange: setOpen, title: '新建影集' }
  if (kind === 'glass') return <GlassTheme effects={false}>
    {trigger}<GlassDialog {...props}>{field}</GlassDialog>
  </GlassTheme>
  if (kind === 'popover') return <Theme>
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Button>打开</Button>
      <Popover.Content><Popover.Dialog aria-label={props.title}>{field}</Popover.Dialog></Popover.Content>
    </Popover>
  </Theme>
  return <Theme>
    {trigger}<DialogPanel {...props} variant={kind === 'drawer' ? 'sheet' : 'dialog'}>{field}</DialogPanel>
  </Theme>
}

describe('overlays already open when the theme mounts', () => {
  it.each(['modal', 'drawer', 'popover', 'glass'])('isolates only the background of %s', async kind => {
    const user = userEvent.setup()
    render(<InitialDialog kind={kind} />)
    const dialog = await screen.findByRole('dialog', { name: '新建影集' })
    const trigger = screen.getByText('打开')
    expect(dialog.closest('[inert], [aria-hidden="true"]')).toBeNull()
    expect(trigger.closest('[inert], [aria-hidden="true"]')).not.toBeNull()
    const field = screen.getByRole('textbox', { name: '标题' })
    await user.type(field, '初夏')
    expect(field).toHaveValue('初夏')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(trigger.closest('[inert], [aria-hidden="true"]')).toBeNull()
    await user.click(trigger)
    expect(await screen.findByRole('dialog', { name: '新建影集' })).toBeVisible()
  })

  it('collects the options before presenting a default-open SelectField', async () => {
    const selected: string[] = []
    render(<Theme>
      <SelectField defaultOpen label="归档到" defaultValue="sea"
        onValueChange={key => { if (key) selected.push(key) }}
        items={[{ id: 'sea', label: '海边' }, { id: 'sunset', label: '晚霞' }]} />
    </Theme>)
    const option = await screen.findByRole('option', { name: '晚霞' })
    expect(option.closest('[inert], [aria-hidden="true"]')).toBeNull()
    await userEvent.setup().click(option)
    expect(selected).toEqual(['sunset'])
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(screen.getByRole('button', { name: /归档到/ })).toHaveTextContent('晚霞')
  })
})

describe('Escape before dialog focus', () => {
  it.each(['modal', 'drawer', 'glass'])('restores the %s opener if inert displaced focus to the body', async kind => {
    const user = userEvent.setup()
    function Example() {
      const [open, setOpen] = useState(false)
      const trigger = <button onClick={() => setOpen(true)}>预览封面</button>
      const props = { open, onOpenChange: setOpen, title: '封面预览', children: <p>靠岸影集</p> }
      return kind === 'glass'
        ? <GlassTheme effects={false}>{trigger}<GlassDialog {...props} /></GlassTheme>
        : <Theme>{trigger}<DialogPanel {...props} variant={kind === 'drawer' ? 'sheet' : 'dialog'} /></Theme>
    }
    render(<Example />)
    const origin = screen.getByRole('button', { name: '预览封面' })
    const focus = HTMLElement.prototype.focus
    const deferred = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options) {
      if (!this.closest('[role="dialog"]')) focus.call(this, options)
    })
    try {
      await user.click(origin)
      const dialog = await screen.findByRole('dialog', { name: '封面预览' })
      origin.blur()
      expect(document.body).toHaveFocus()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      await waitFor(() => expect(origin).toHaveFocus())
    } finally { deferred.mockRestore() }
  })
})
