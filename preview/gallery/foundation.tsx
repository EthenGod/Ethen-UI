import { useEffect, useRef, useState } from 'react'
import { ReflowCopy } from '../shell/reflow-copy.js'
import { keywords } from '../../scripts/catalog-search.mjs'
import { MenuPreview, TablePreview, DatesPreview } from './collections.js'
import { useNoteOptions, ArchivePreview, ScrollPreview, tabSections } from './essentials.js'
import { NavigationPreview } from './navigation.js'
import { LevelIcon } from './level-icon.js'
import { SuccessIcon } from './success-icon.js'
import { RotateCcw, ChevronDown, FileText, Heart, Info, Layers, Plus } from '../../src/vendor/icons/index.js'
import { Accordion, Avatar, Button, Card, Checkbox, DialogPanel, Field, FieldGroup, TextArea, TextField, ToastProvider, Label, Modal, Notice, Popover, SelectField, Slider, Skeleton, Spinner, StatusBadge, Tabs, ToggleField, TooltipGroup } from '../../src/components/index.js'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../../src/layout/index.js'
import type { ShowcaseItem } from './types.js'
import { SkeletonPreview } from './skeleton-preview.js'
import './icon-motion.css'

function ButtonsPreview() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'done'>('idle')
  const [liked, setLiked] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  function tryAction() {
    if (status === 'pending') return
    setStatus('pending')
    timer.current = setTimeout(() => { setStatus('done'); timer.current = null }, 800)
  }
  return <div className="eu-show-foundation eu-show-buttons-demo">
    <div className="eu-show-button-line">
      <Button onPress={tryAction} isPending={status === 'pending'}>{status === 'pending' ? <Spinner size="sm" color="current" aria-hidden="true" /> : status === 'done' ? <SuccessIcon size={16} /> : <Plus data-eu-icon-action="add" size={16} aria-hidden="true" />}{status === 'pending' ? '处理中' : status === 'done' ? '完成，再试一次' : '试试点击'}</Button>
      <Button variant="secondary" onPress={() => setLiked(value => !value)} aria-pressed={liked}><Heart data-eu-icon-action="favorite" size={16} className="eu-show-favorite-icon" aria-hidden="true" fill={liked ? 'currentColor' : 'transparent'} />收藏</Button>
    </div>
    <div className="eu-show-button-line"><Button variant="outline" size="sm" onPress={tryAction} isDisabled={status === 'pending'}>描边</Button><Button variant="ghost" size="sm" onPress={tryAction} isDisabled={status === 'pending'}>轻量</Button><Button variant="ghost" size="sm" onPress={() => setLiked(false)}>重置收藏<RotateCcw size={14} data-eu-icon-action="reset" aria-hidden="true" /></Button></div>
    <div className="eu-show-button-line eu-show-button-states">
      <Button variant="secondary" size="sm" isDisabled>禁用状态</Button>
      <span className="eu-suite-sr" role="status">
        {status === 'done' ? '操作完成' : status === 'pending' ? '正在处理' : ''}
      </span>
    </div>
  </div>
}

function FieldsPreview() {
  const [title, setTitle] = useState('Ethen UI')
  return <FieldGroup legend="项目资料" className="eu-show-foundation eu-show-field-demo"><Field label="项目名称" value={title} onValueChange={setTitle} error={!title.trim() ? '请输入项目名称' : undefined} placeholder="输入项目名称" /><Field label="创建者" defaultValue="Ethen" isReadOnly /></FieldGroup>
}

function SelectionPreview() {
  const [selected, setSelected] = useState(true)
  return <div className="eu-show-foundation eu-show-selection-demo">
    <ToggleField label="桌面通知" isSelected={selected} onChange={setSelected} />
    <ToggleField label="自动同步" isDisabled defaultSelected />
    <div className="eu-show-checks" role="group" aria-label="权限选项">
      {['设计', '开发', '只读'].map(label => <Checkbox key={label} defaultSelected={label === '设计'} isDisabled={label === '只读'}>
        <Checkbox.Content>
          <Label>{label}</Label>
          <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
        </Checkbox.Content>
      </Checkbox>)}
    </div>
  </div>
}

const paletteOptions = [{ id: 'blue', label: '远山蓝', description: '清晰的蓝色强调' }, { id: 'teal', label: '松石绿', description: '柔和的青绿色' }, { id: 'rose', label: '蔷薇粉', description: '温暖的玫瑰色' }]
function SelectPreview() {
  const [value, setValue] = useState<string | null>('blue')
  return <div className="eu-show-foundation eu-show-select-demo"><SelectField label="强调色" items={paletteOptions} value={value} onValueChange={setValue} /><div className={'eu-show-palette-sample eu-show-palette-' + value} aria-hidden="true"><span /><span /><span /><span /></div></div>
}

function NoteInput(props: ReturnType<typeof useNoteOptions>['props']) {
  const [note, setNote] = useState('午后退潮，浅滩露出一条白色的沙脊。')
  return <TextField value={note} onChange={setNote}>
    <Label>照片说明</Label>
    <TextArea {...props} characterLimit={80} rows={3} placeholder="写下拍摄时的故事" />
  </TextField>
}

function NotesPreview() {
  const options = useNoteOptions()
  return <div className="eu-example-note">
    <NoteInput {...options.props} />
    <Checkbox defaultSelected>
      <Checkbox.Content>
        <Label>分享时附上说明</Label>
        <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
      </Checkbox.Content>
    </Checkbox>
    {options.settings}
  </div>
}

function ToastPreview() {
  return <ToastProvider historyDuration={300_000}><ArchivePreview Confirm={DialogPanel}
    cancel={<Button slot="close" autoFocus variant="secondary">取消</Button>} /></ToastProvider>
}

function TabsPreview() {
  return <Tabs className="eu-show-foundation eu-show-tabs-demo" defaultSelectedKey="create">
    <Tabs.ListContainer><Tabs.List aria-label="创作方式">
      {tabSections.map(({ value, label }) => <Tabs.Tab key={value} id={value}>{label}<Tabs.Indicator /></Tabs.Tab>)}
    </Tabs.List></Tabs.ListContainer>
    {tabSections.map(({ value, content }) => <Tabs.Panel key={value} id={value}>{content}</Tabs.Panel>)}
  </Tabs>
}

function AccordionPreview() {
  return <Accordion className="eu-show-foundation eu-show-accordion-demo" defaultExpandedKeys={['colors']}>
    {[{ id: 'colors', title: '颜色与主题', body: '浅色与深色，共用相同的组件结构。' }, { id: 'motion', title: '交互与动效', body: '进入 250ms，退出 200ms；尊重减少动态效果偏好。' }, { id: 'access', title: '键盘与焦点', body: '使用 Tab 移动焦点，Enter 或空格展开。' }].map(item => <Accordion.Item key={item.id} id={item.id}><Accordion.Heading><Accordion.Trigger>{item.title}<Accordion.Indicator><ChevronDown size={16} aria-hidden="true" /></Accordion.Indicator></Accordion.Trigger></Accordion.Heading><Accordion.Panel><Accordion.Body><ReflowCopy>{item.body}</ReflowCopy></Accordion.Body></Accordion.Panel></Accordion.Item>)}
  </Accordion>
}

function ModalPreview() {
  const [confirmed, setConfirmed] = useState(false)
  const [name, setName] = useState('未命名项目')
  return <div className="eu-show-foundation eu-show-modal-demo">
    <Modal><Button variant="primary"><Layers data-eu-icon-action="layers" size={16} aria-hidden="true" />打开弹窗</Button><Modal.Backdrop><Modal.Container size="sm"><Modal.Dialog className="eu-show-foundation-modal"><Modal.Header className="eu-dialog-header"><Modal.Heading>新建项目</Modal.Heading><Modal.CloseTrigger aria-label="关闭演示弹窗" /></Modal.Header><Modal.Body><Field label="项目名称" value={name} onValueChange={setName} /></Modal.Body><Modal.Footer><Button slot="close" variant="secondary">取消</Button><Button slot="close" isDisabled={!name.trim()} onPress={() => setConfirmed(true)}>创建项目</Button></Modal.Footer></Modal.Dialog></Modal.Container></Modal.Backdrop></Modal>
    <span className="eu-show-foundation-note" role="status">{confirmed ? '项目已创建' : ''}</span>
  </div>
}

function PopoverPreview() {
  const [selected, setSelected] = useState('蓝色')
  return <div className="eu-show-foundation eu-show-popover-demo">
    <div className="eu-show-button-line"><TooltipGroup>
      <TooltipGroup.Item label="也支持键盘聚焦">
        <Button variant="outline"><Info data-eu-icon-action="info" size={16} aria-hidden="true" />悬停提示</Button>
      </TooltipGroup.Item>
      <Popover>
        <TooltipGroup.Item label="选择强调色">
          <Button variant="secondary" className="eu-show-icon-expander">点开浮层<ChevronDown size={16} aria-hidden="true" /></Button>
        </TooltipGroup.Item>
        <Popover.Content className="eu-show-foundation-popover"><Popover.Dialog>
          <Popover.Heading>选择强调色</Popover.Heading>
          <div className="eu-show-button-line">{['蓝色', '绿色', '粉色'].map(color =>
            <Button key={color} size="sm" variant={selected === color ? 'primary' : 'secondary'}
              aria-pressed={selected === color} onPress={() => setSelected(color)}>{color}</Button>
          )}</div>
        </Popover.Dialog></Popover.Content>
      </Popover>
    </TooltipGroup></div>
    <span className="eu-show-foundation-note" role="status">当前选择：{selected}</span>
  </div>
}

function FeedbackPreview() {
  const [tone, setTone] = useState<'success' | 'warning' | 'danger'>('success')
  const messages = { success: { title: '更改已保存', body: '所有内容均已同步。' }, warning: { title: '有未保存的更改', body: '离开前请保存当前内容。' }, danger: { title: '保存失败', body: '输入已保留，可以重试。' } }
  return <div className="eu-show-foundation eu-show-feedback-demo"><div className="eu-show-button-line"><StatusBadge tone="success">已同步</StatusBadge><StatusBadge tone="warning">待保存</StatusBadge><StatusBadge tone="danger">失败</StatusBadge></div><Notice tone={tone} title={messages[tone].title}>{messages[tone].body}</Notice><div className="eu-show-button-line" role="group" aria-label="提示状态">{([{ id: 'success', label: '成功' }, { id: 'warning', label: '提醒' }, { id: 'danger', label: '错误' }] as const).map(item => <Button key={item.id} size="sm" variant={tone === item.id ? 'secondary' : 'ghost'} aria-pressed={tone === item.id} onPress={() => setTone(item.id)}>{item.label}</Button>)}</div></div>
}

function CardPreview() {
  const [following, setFollowing] = useState(false)
  return <Card className="eu-show-foundation eu-show-profile-card"><Card.Header><Avatar size="lg" className="eu-show-profile-avatar"><Avatar.Fallback>E</Avatar.Fallback></Avatar><div><Card.Title>Ethen</Card.Title><Card.Description>产品设计师</Card.Description></div><span className="eu-show-profile-online" aria-label="在线" /></Card.Header><Card.Content><div className="eu-show-profile-tags"><span>界面设计</span><span>交互设计</span></div></Card.Content><Card.Footer><span className="eu-show-profile-tag">Ethen UI</span><Button size="sm" variant={following ? 'secondary' : 'primary'} aria-pressed={following} onPress={() => setFollowing(value => !value)}>{following ? <SuccessIcon size={14} /> : <Plus data-eu-icon-action="add" size={14} aria-hidden="true" />}关注</Button></Card.Footer></Card>
}

function SliderPreview() {
  const [value, setValue] = useState(64)
  const [brightness, setBrightness] = useState(80)
  return <div className="eu-show-foundation eu-show-slider-demo"><Slider value={value} onChange={next => setValue(typeof next === 'number' ? next : next[0])} minValue={0} maxValue={100} step={1}><Label><LevelIcon kind="volume" value={value} />音量</Label><Slider.Output /><Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track></Slider><Slider value={brightness} onChange={next => setBrightness(typeof next === 'number' ? next : next[0])} minValue={0} maxValue={100} step={1}><Label><LevelIcon kind="brightness" value={brightness} />亮度</Label><Slider.Output /><Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track></Slider></div>
}

function ResizablePreview() {
  if (typeof ResizeObserver === 'undefined') {
    return <Notice tone="warning" title="当前浏览器无法调整分栏">拖动分栏需要 ResizeObserver。仍可查看示例代码。</Notice>
  }
  return <div className="eu-show-foundation eu-show-resizable-demo"><ResizablePanelGroup orientation="horizontal"><ResizablePanel defaultSize="45%" minSize="25%"><div className="eu-show-resize-pane eu-show-resize-pane-first"><Layers data-eu-icon-passive="pane" size={21} strokeWidth={1.5} /><span>导航</span></div></ResizablePanel><ResizableHandle aria-label="调整演示分栏宽度" /><ResizablePanel minSize="25%"><div className="eu-show-resize-pane"><FileText data-eu-icon-passive="document" size={21} strokeWidth={1.5} /><span>内容</span></div></ResizablePanel></ResizablePanelGroup><span className="eu-show-foundation-note">拖动分隔线，或使用方向键</span></div>
}

function LoadingPreview() {
  return <SkeletonPreview Placeholder={props => <Skeleton {...props} animationType="shimmer" />} />
}

export const foundationDemos: ShowcaseItem[] = [
  { id: 'buttons', name: 'Button', title: '按钮', description: '主要、次要、描边与禁用状态。', source: 'HeroUI', tags: ['按钮', 'button', '状态', 'loading', '基础'], Preview: ButtonsPreview, stageClassName: 'eu-show-stage-buttons', code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useEffect, useRef, useState } from 'react'
import { Button, Spinner } from '@ethengod/ui'

function ButtonDemoContent() {
  const [status, setStatus] = useState('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  function run() {
    if (status === 'pending') return
    setStatus('pending')
    timer.current = setTimeout(() => setStatus('done'), 800)
  }
  return <Button style={{ minInlineSize: 'min(100%, 10em)' }}
    onPress={run} isPending={status === 'pending'}>
    {status === 'pending' && <Spinner size="sm" color="current" aria-hidden="true" />}
    {status === 'pending' ? '处理中' : status === 'done' ? '完成，再试一次' : '试试点击'}
  </Button>
}

export function ButtonExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <ButtonDemoContent />
    </Theme>
  )
}` },
  { id: 'fields', name: 'Field', title: '输入与校验', description: '输入、只读与即时校验。', source: 'Ethen UI / HeroUI', tags: ['输入', '表单', 'input', 'field', '校验'], Preview: FieldsPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Field, FieldGroup } from '@ethengod/ui'

function FieldDemoContent() {
  const [title, setTitle] = useState('Ethen UI')
  return <FieldGroup legend="项目资料">
    <Field label="项目名称" value={title} onValueChange={setTitle}
      error={!title.trim() ? '请输入项目名称' : undefined} />
    <Field label="创建者" defaultValue="Ethen" isReadOnly />
  </FieldGroup>
}

export function FieldExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <FieldDemoContent />
    </Theme>
  )
}` },
  { id: 'selection', name: 'Switch / Checkbox', title: '开关与复选', description: '开关、复选与禁用状态。', source: 'HeroUI', tags: ['开关', '复选', '选择', 'switch', 'checkbox'], Preview: SelectionPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Checkbox, ToggleField } from '@ethengod/ui'

function SelectionDemoContent() {
  const [enabled, setEnabled] = useState(true)
  return <>
    <ToggleField label="桌面通知" isSelected={enabled} onChange={setEnabled} />
    <Checkbox defaultSelected>
      <Checkbox.Content>
        <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
        设计
      </Checkbox.Content>
    </Checkbox>
  </>
}

export function SelectionExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <SelectionDemoContent />
    </Theme>
  )
}` },
  { id: 'select', name: 'SelectField', title: '下拉选择', description: '选项描述、选中状态与键盘选择。', source: 'Ethen UI / HeroUI', tags: ['下拉', '选择', 'select', '颜色'], Preview: SelectPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { SelectField } from '@ethengod/ui'

function SelectDemoContent() {
  const [color, setColor] = useState<string | null>('blue')
  return <SelectField label="强调色" value={color}
    onValueChange={setColor} items={[
      { id: 'blue', label: '远山蓝', description: '清晰的蓝色强调' },
      { id: 'teal', label: '松石绿', description: '柔和的青绿色' },
      { id: 'rose', label: '蔷薇粉', description: '温暖的玫瑰色' },
    ]} />
}

export function SelectExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <SelectDemoContent />
    </Theme>
  )
}` },
  { id: 'notes', name: 'TextArea / Checkbox', title: '多行输入与复选', description: '写下照片说明，选择分享时要附上的内容。',
    source: 'Ethen UI', tags: [...keywords.TextArea, ...keywords.Checkbox], Preview: NotesPreview,
    code: `import { Theme, type ThemeProps, TextField, TextArea, Label, Checkbox } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function PhotoNote({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  return <Theme mode={mode}>
    <TextField name="note">
      <Label>照片说明</Label>
      <TextArea characterLimit={80} resize="both" counterMode="always" rows={3} />
    </TextField>
    <Checkbox name="share" defaultSelected>
      <Checkbox.Content>
        <Label>分享时附上说明</Label>
        <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
      </Checkbox.Content>
    </Checkbox>
  </Theme>
}` },
  { id: 'tabs', name: 'Tabs', title: '标签页', description: '选中层平滑移动，内容同步切换。', source: 'HeroUI', tags: [...keywords.Tabs, '导航', '切换'], Preview: TabsPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { Tabs } from '@ethengod/ui'

function TabsDemoContent() {
  return <Tabs defaultSelectedKey="create">
    <Tabs.ListContainer><Tabs.List aria-label="创作方式">
      <Tabs.Tab id="create">最近<Tabs.Indicator /></Tabs.Tab>
      <Tabs.Tab id="explore">浏览<Tabs.Indicator /></Tabs.Tab>
    </Tabs.List></Tabs.ListContainer>
    <Tabs.Panel id="create">组件规范 · 今天编辑</Tabs.Panel>
    <Tabs.Panel id="explore">颜色与间距 · 12 条规则</Tabs.Panel>
  </Tabs>
}

export function TabsExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <TabsDemoContent />
    </Theme>
  )
}` },
  { id: 'slider', name: 'Slider', title: '滑块', description: '连续调整，支持键盘微调。', source: 'HeroUI', tags: ['滑块', '音量', 'slider', '范围'], Preview: SliderPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Label, Slider } from '@ethengod/ui'

function SliderDemoContent() {
  const [value, setValue] = useState(64)
  return <Slider value={value} minValue={0} maxValue={100}
    onChange={next => setValue(typeof next === 'number' ? next : next[0])}>
    <Label>音量</Label><Slider.Output />
    <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
  </Slider>
}

export function SliderExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <SliderDemoContent />
    </Theme>
  )
}` },
  { id: 'card', name: 'Card / Avatar', title: '卡片与头像', description: '头像、内容和操作的完整组合。', source: 'HeroUI', tags: ['卡片', '头像', 'card', 'avatar'], Preview: CardPreview, stageClassName: 'eu-show-stage-profile', code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Avatar, Button, Card } from '@ethengod/ui'

function CardDemoContent() {
  const [following, setFollowing] = useState(false)
  return <Card>
    <Card.Header>
      <Avatar><Avatar.Fallback>E</Avatar.Fallback></Avatar>
      <Card.Title>Ethen</Card.Title>
      <Card.Description>设计清晰、自然的界面。</Card.Description>
    </Card.Header>
    <Card.Footer><Button size="sm" variant={following ? 'secondary' : 'primary'} aria-pressed={following}
      onPress={() => setFollowing(value => !value)}>
      关注
    </Button></Card.Footer>
  </Card>
}

export function CardExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <CardDemoContent />
    </Theme>
  )
}` },
  { id: 'popover', name: 'Popover / Tooltip', title: '浮层与提示', description: '悬停提示与可交互的浮层。', source: 'HeroUI', tags: [...keywords.Popover, '提示', 'tooltip', '悬停'], Preview: PopoverPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { Button, Popover, TooltipGroup } from '@ethengod/ui'

function PopoverDemoContent() {
  return <TooltipGroup>
    <TooltipGroup.Item label="键盘聚焦时也会显示">
      <Button variant="outline">悬停提示</Button>
    </TooltipGroup.Item>
    <Popover>
      <TooltipGroup.Item label="选择强调色">
        <Button variant="secondary">点开浮层</Button>
      </TooltipGroup.Item>
      <Popover.Content><Popover.Dialog>
        <Popover.Heading>选择强调色</Popover.Heading>
        <p>这里可以放补充内容或操作。</p>
      </Popover.Dialog></Popover.Content>
    </Popover>
  </TooltipGroup>
}

export function PopoverExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <PopoverDemoContent />
    </Theme>
  )
}` },
  { id: 'modal', name: 'Modal', title: '模态弹窗', description: '表单确认、焦点约束与关闭返回。', source: 'HeroUI', tags: ['弹窗', 'modal', 'dialog', '浮层'], Preview: ModalPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Button, Field, Modal } from '@ethengod/ui'

function ModalDemoContent() {
  const [name, setName] = useState('未命名项目')
  return <Modal>
    <Button variant="secondary">打开弹窗</Button>
    <Modal.Backdrop><Modal.Container size="sm"><Modal.Dialog>
      <Modal.CloseTrigger aria-label="关闭演示弹窗" />
      <Modal.Header><Modal.Heading>新建项目</Modal.Heading></Modal.Header>
      <Modal.Body><Field label="项目名称" value={name} onValueChange={setName} /></Modal.Body>
      <Modal.Footer>
        <Button slot="close" variant="secondary">取消</Button>
        <Button slot="close" isDisabled={!name.trim()}>创建项目</Button>
      </Modal.Footer>
    </Modal.Dialog></Modal.Container></Modal.Backdrop>
  </Modal>
}

export function ModalExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <ModalDemoContent />
    </Theme>
  )
}` },
  { id: 'feedback', name: 'Notice / StatusBadge', title: '状态反馈', description: '成功、提醒与错误反馈。', source: 'Ethen UI / HeroUI', tags: ['状态', '反馈', 'notice', 'badge', '错误', '提示'], Preview: FeedbackPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { useState } from 'react'
import { Button, Notice, StatusBadge } from '@ethengod/ui'

function FeedbackDemoContent() {
  const [failed, setFailed] = useState(false)
  return <>
    <StatusBadge tone={failed ? 'danger' : 'success'}>{failed ? '失败' : '就绪'}</StatusBadge>
    <Notice tone={failed ? 'danger' : 'success'}
      title={failed ? '这次没有完成' : '一切准备就绪'}>
      {failed ? '输入已保留，可以重试。' : '可以继续下一步。'}
    </Notice>
    <Button variant="secondary" onPress={() => setFailed(value => !value)}>切换状态</Button>
  </>
}

export function FeedbackExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <FeedbackDemoContent />
    </Theme>
  )
}` },
  { id: 'toast', name: 'ToastProvider', title: '确认与通知', description: '归档前先确认，试试连续收藏和置顶，再展开通知或查看记录。',
    source: 'Ethen UI', tags: [...keywords.ToastProvider, ...keywords.DialogPanel, 'DialogPanel', 'useToast', 'useToastHistory'], Preview: ToastPreview,
    code: `import { useState } from 'react'
import { Theme, type ThemeProps, Button, DialogPanel, ToastProvider, useToast, useToastHistory } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

function AlbumAction() {
  const [open, setOpen] = useState(false)
  const [archived, setArchived] = useState<string>()
  const toast = useToast()
  const history = useToastHistory()
  function restore() {
    setArchived(undefined)
    toast.add({ title: '已恢复「海岸」', tone: 'success' })
  }
  function archive() {
    setOpen(false)
    setArchived(toast.add({ title: '已归档「海岸」', tone: 'success', timeout: 8000,
      action: { label: '撤销', onPress: restore } }))
  }
  return <>
    <Button onPress={() => {
      if (!archived) return setOpen(true)
      toast.close(archived)
      restore()
    }}>
      {archived ? '恢复影集' : '归档影集'}
    </Button>
    {history.length > 0 && <details>
      <summary>通知记录 · {history.length}</summary>
      <ol>{history.map(item => <li key={item.id}>{item.title}</li>)}</ol>
    </details>}
    <DialogPanel role="alertdialog" title="归档「海岸」？"
      description="影集将移出最近列表，照片仍会保留。"
      open={open} onOpenChange={setOpen} actions={<>
        <Button slot="close" variant="secondary" autoFocus>取消</Button>
        <Button variant="primary" onPress={archive}>归档</Button>
      </>} />
  </>
}

export function PhotoArchive({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  return <Theme mode={mode}>
    <ToastProvider historyDuration={300_000}><AlbumAction /></ToastProvider>
  </Theme>
}` },
  { id: 'accordion', name: 'Accordion', title: '折叠面板', description: '逐项展开，保留键盘操作。', source: 'HeroUI', tags: ['折叠', '面板', 'accordion', '展开'], Preview: AccordionPreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { Accordion } from '@ethengod/ui'

function AccordionDemoContent() {
  return <Accordion defaultExpandedKeys={['colors']}>
    <Accordion.Item id="colors">
      <Accordion.Heading><Accordion.Trigger>
        颜色与主题<Accordion.Indicator />
      </Accordion.Trigger></Accordion.Heading>
      <Accordion.Panel><Accordion.Body>
        明暗切换时，控件与浮层一起响应。
      </Accordion.Body></Accordion.Panel>
    </Accordion.Item>
  </Accordion>
}

export function AccordionExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <AccordionDemoContent />
    </Theme>
  )
}` },
  { id: 'resizable', name: 'Resizable', title: '可调整分栏', description: '可拖动、可用键盘调整的分栏。', source: 'shadcn/ui', tags: ['分栏', '布局', '拖动', 'resizable', 'shadcn'], Preview: ResizablePreview, code: `import { Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@ethengod/ui/layout'

function ResizableDemoContent() {
  return <ResizablePanelGroup orientation="horizontal" style={{ height: 180 }}>
    <ResizablePanel defaultSize="45%" minSize="25%">左侧</ResizablePanel>
    <ResizableHandle aria-label="调整分栏宽度" />
    <ResizablePanel minSize="25%">右侧</ResizablePanel>
  </ResizablePanelGroup>
}

export function ResizableExample({ mode }: { mode?: ColorMode } = {}) {
  return (
    <Theme mode={mode} accent="blue">
      <ResizableDemoContent />
    </Theme>
  )
}` },
  { id: 'skeleton', name: 'Skeleton', title: '骨架加载', description: '先预留封面与文字的位置，载入稍久时再显示占位。', source: 'HeroUI',
    tags: ['骨架', '加载', '占位', 'skeleton'], Preview: LoadingPreview, code: `import { Skeleton, Theme, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function SkeletonExample({ mode }: { mode?: ColorMode } = {}) {
  return <Theme mode={mode}><section aria-label="封面" aria-busy="true">
    <Skeleton aria-hidden="true" animationType="shimmer" style={{ width: 68, height: 68, borderRadius: 9 }} />
  </section></Theme>
}` },
  { id: 'menu', name: 'ActionMenu', title: '操作菜单', description: '点更多或右键点击照片。键盘聚焦照片后按 Shift + F10。',
    source: 'Ethen UI', tags: [...keywords.ActionMenu, ...keywords.ContextMenu, 'ContextMenu'], Preview: MenuPreview,
    code: `import { useState } from 'react'
import { Theme, type ThemeProps, ActionMenu, ContextMenu, Button } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function PhotoActions({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  const [saved, setSaved] = useState(false)
  const actions = {
    label: '照片操作',
    items: [{ id: 'star', label: saved ? '取消收藏' : '收藏照片' }],
    onAction: () => setSaved(value => !value),
  }
  return <Theme mode={mode}>
    <ContextMenu {...actions}>{saved ? '已收藏浅滩' : '浅滩'}</ContextMenu>
    <ActionMenu {...actions} trigger={<Button>更多</Button>} />
  </Theme>
}` },
  { id: 'table', name: 'DataTable', title: '数据表格', description: '按列排序，选择的影集在重新排序后仍保持勾选。',
    source: 'Ethen UI', tags: keywords.DataTable, Preview: TablePreview, stageClassName: 'eu-show-table',
    code: `import { useState } from 'react'
import { Theme, type ThemeProps, DataTable } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function AlbumsTable({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  const rows = [{ id: 'a', name: '山野', count: 18 }, { id: 'b', name: '海岸', count: 7 }]
  const [keys, setKeys] = useState<string[]>([])
  return <Theme mode={mode}>
    <DataTable label="影集" defaultSort={{ column: 'album' }} rows={rows} getRowKey={row => row.id}
      getRowLabel={row => row.name} selectOnRowClick selectedKeys={keys} onSelectionChange={setKeys}
      columns={[
        { id: 'album', label: '影集', render: row => row.name, compare: (a, b) => a.name.localeCompare(b.name, 'zh-CN') },
        { id: 'size', label: '张数', isQuantity: true, render: row => row.count, compare: (a, b) => a.count - b.count },
      ]} />
  </Theme>
}` },
  { id: 'dates', name: 'DatePicker', title: '日历与日期选择', description: '可直接键入年月日，或用方向键在月历上选取日期。',
    source: 'Ethen UI', tags: [...keywords.DatePicker, ...keywords.Calendar, 'Calendar'], Preview: DatesPreview,
    code: `import { useState } from 'react'
import { Theme, type ThemeProps, Calendar, DatePicker } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function Schedule({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  const [date, setDate] = useState<string | null>(() => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  })
  return <Theme mode={mode}>
    <DatePicker label="展览日期" name="opening" value={date} onChange={setDate} />
    <Calendar label="展览月历" value={date} onChange={setDate} />
  </Theme>
}` },
  { id: 'scroll', name: 'ScrollArea', title: '滚动区域', description: '在限定高度内浏览影集，支持键盘与拖动滚动条。',
    source: 'Ethen UI', tags: [...keywords.ScrollArea], Preview: ScrollPreview,
    code: `import { Theme, type ThemeProps, ScrollArea } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function RecentAlbums({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  const albums = ['山野', '海岸', '林间', '风口', '薄雾', '雪线', '云海', '潮汐', '灯塔']
  return <Theme mode={mode}>
    <ScrollArea label="最近影集" className="eu-scroll-fade" style={{ maxHeight: 148 }}>
      {albums.map(name => <p key={name}>{name}</p>)}
    </ScrollArea>
  </Theme>
}` },
  { id: 'navigation', name: 'Pagination', title: '分页导航', description: '返回上级影集，按页浏览照片，用键帽提示键盘操作。',
    source: 'Ethen UI', tags: ['面包屑', '路径', '导航', '快捷键', '键帽', 'Breadcrumb', 'Kbd', 'pagination'], Preview: () => <NavigationPreview />,
    code: `import { useState } from 'react'
import { Theme, type ThemeProps, Breadcrumb, Pagination, Kbd } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function Album({ mode }: Pick<ThemeProps, 'mode'> = {}) {
  const [page, setPage] = useState(1)
  const photos = ['云海', '雪线', '林间', '薄雾']
  return <Theme mode={mode}>
    <Breadcrumb ancestors={[{ label: '影集', href: '/albums' }]} current="山野" />
    <p role="status">{photos[page - 1]}</p>
    <Pagination page={page} pageCount={photos.length} onPageChange={setPage} />
    <p><Kbd>Tab</Kbd> 移动焦点 <Kbd>Enter</Kbd> 确认</p>
  </Theme>
}` },
]
