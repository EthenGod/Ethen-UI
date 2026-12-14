import { useId, useState } from 'react'
import { Accordion, Button, ButtonGroup, Checkbox, CheckboxGroup, Chip, ComboBox, Description, EmptyState, Field, FieldError, Form, Input, Label, ListBox,
  Notice, Panel, ProgressBar, Radio, RadioGroup, Separator, Skeleton, Slider, StatusBadge, Tabs, TextArea, TextField, Tooltip, TooltipGroup,
  useTheme, useThemeContainer } from '../../src/index.js'
import { AnimatedNumber, BorderBeam, ContentTransition, MotionProvider, Reveal, StaggerList, useReducedMotionPreference } from '../../src/motion/index.js'
import { GlassButton, GlassField, GlassSegmented, GlassSelect, GlassSurface, GlassSwitch, GlassTheme, GlassTooltip, GlassTooltipGroup } from '../../src/glass/index.js'

export function AlbumActions({ glass }: { glass: boolean }) {
  const [busy, setBusy] = useState(false)
  const [second, setSecond] = useState(false)
  const [events, setEvents] = useState<string[]>([])
  const Action = glass ? GlassButton : Button
  const record = (event: string) => setEvents(list => [...list, event + (second ? 'B' : 'A')])
  const actions = {
    isPending: busy,
    onPress: () => record('press'),
    onClick: () => record('click'),
  }
  const view = <div className="eu-review-frame eu-review-grid">
    <label><input type="checkbox" checked={busy} onChange={e => setBusy(e.target.checked)} />同步中</label>
    <label><input type="checkbox" checked={second} onChange={e => setSecond(e.target.checked)} />下一本相册</label>
    <form onSubmit={e => { e.preventDefault(); record('submit') }} onReset={() => record('reset')}>
      <label>草稿<input defaultValue="初稿" /></label>
      <Action {...actions} type="submit">提交</Action>
      <Action {...actions} type="reset">重置</Action>
    </form>
    {glass && <GlassSurface>
      <GlassButton variant={second ? 'primary' : 'ghost'} onPress={() => setSecond(value => !value)}>
        切换相册
      </GlassButton>
      <GlassSurface data-album-summary style={{ height: second ? 84 : 32, paddingInline: 12 }}>
        <span>同步记录</span>
        {second && <p>已保存 24 张照片</p>}
      </GlassSurface>
      <GlassTheme effects={second} motion={second ? 'reduced' : 'system'}>
        <GlassSurface>静态预览</GlassSurface>
      </GlassTheme>
    </GlassSurface>}
    <output>{events.join(' ')}</output>
  </div>
  return glass ? <GlassTheme>{view}</GlassTheme> : view
}

export function AlbumHints({ glass }: { glass: boolean }) {
  const Group = glass ? GlassTooltipGroup : TooltipGroup
  const Item = glass ? GlassTooltip : TooltipGroup.Item
  const Action = glass ? GlassButton : Button
  const line = <div className="eu-review-line">
    <Action>返回</Action>
    <Group>
      <Item label="按修改时间排序并展开影集里的共享文件、拍摄日期与地点"><Action>详情</Action></Item>
      <Item label="收藏"><Action>星标</Action></Item>
    </Group>
  </div>
  return glass ? <GlassTheme>{line}</GlassTheme> : line
}

export function AlbumFeedback() {
  const [failed, fail] = useState(true)
  return <div data-feedback="" style={{ width: 216 }}>
    <Panel title="海岸" action={<StatusBadge>UploadingOriginals</StatusBadge>}>
      <Notice tone={failed ? 'danger' : 'success'} title={failed ? '归档失败' : '归档完成'}
        action={<Button onPress={() => fail(false)}>完成归档并返回</Button>}>
        {failed ? '你的更改已保留，请检查网络后重试。' : '协作者已收到影集更新。'}
      </Notice>
    </Panel>
    <EmptyState title="还没有照片" action={<Button>从共享相册导入新的照片</Button>} />
  </div>
}

export function AlbumTools() {
  const add = <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 24 24" stroke="currentColor">
    <path d="M4 12h16M12 4v16" />
  </svg>
  return <div data-album-tools="">
    <ButtonGroup aria-label="照片">
      <Button isIconOnly aria-label="添加照片">{add}</Button>
      <Button isIconOnly isDisabled aria-label="添加视频">{add}</Button>
    </ButtonGroup>
    <GlassTheme>
      <GlassButton size="icon" aria-label="添加素材">{add}</GlassButton>
      <GlassButton size="icon" aria-label="添加文件夹" style={{ width: 88 }}>{add}</GlassButton>
    </GlassTheme>
  </div>
}

export function AlbumLevels() {
  return <div style={{ maxWidth: 312, padding: 24 }}>
    {(['horizontal', 'vertical'] as const).map(axis => <div key={axis} style={{ height: axis === 'vertical' ? 292 : 100 }}>
      <Slider orientation={axis} defaultValue={25} minValue={0} maxValue={100}>
        <Label>{axis === 'vertical' ? '亮度' : '音量'}</Label><Slider.Output />
        <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
      </Slider>
    </div>)}
  </div>
}

export function TransferProgress() {
  const [waiting, setWaiting] = useState(true)
  return <div style={{ display: 'grid', gap: 16, maxWidth: 284 }}>
    <ProgressBar isIndeterminate={waiting} value={89}>
      <Label>Album_Export_2026_December_Public_Shared_Gallery_Volume_6</Label>
      <ProgressBar.Output />
      <ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track>
    </ProgressBar>
    <Button onPress={() => setWaiting(value => !value)}>{waiting ? '继续导出' : '重新准备'}</Button>
  </div>
}

export function AlbumPermissions() {
  const [expanded, setExpanded] = useState(new Set<string | number>(['team']))
  return <div style={{ maxWidth: 360 }}>
    <Button onPress={() => setExpanded(new Set())}>全部收起</Button>
    <Accordion expandedKeys={expanded} onExpandedChange={setExpanded}>
      <Accordion.Item id="team">
        <Accordion.Heading><Accordion.Trigger>团队与共享<Accordion.Indicator /></Accordion.Trigger></Accordion.Heading>
        <Accordion.Panel><Accordion.Body><Field label="影集名称" /></Accordion.Body></Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item id="files">
        <Accordion.Heading><Accordion.Trigger>文件夹权限<Accordion.Indicator /></Accordion.Trigger></Accordion.Heading>
        <Accordion.Panel><Accordion.Body>仅成员可见</Accordion.Body></Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  </div>
}

export function ManualTabs() {
  const [updates, refresh] = useState(0)
  const [vertical, setVertical] = useState(false)
  const labels = ['全部文档', '城市公共空间调研 2026 年度修订记录', '最近更新', '离线阅读', '回收站', '草稿箱', '已归档']
  return <div style={{ display: 'grid', width: vertical ? 155 : 236, zoom: vertical ? 1 : 1.5 }}>
    <Tabs variant="secondary" keyboardActivation="manual" orientation={vertical ? 'vertical' : 'horizontal'}>
      <Tabs.ListContainer style={{ height: vertical ? 176 : undefined }}>
        <Tabs.List aria-label="文件夹">{labels.map(label =>
          <Tabs.Tab key={label} id={label}>{label}{label === '最近更新' && ` (${updates})`}<Tabs.Indicator /></Tabs.Tab>)}</Tabs.List>
      </Tabs.ListContainer>
      {labels.map(label => <Tabs.Panel key={label} id={label}>{label}的项目</Tabs.Panel>)}
    </Tabs>
    <Button onPress={() => refresh(n => n + 1)}>刷新计数</Button>
    <Button onPress={() => setVertical(v => !v)}>切换排列</Button>
  </div>
}

export function Controls() {
  const [note, setNote] = useState('沿岸')
  const [value, setValue] = useState(50)
  const [saved, setSaved] = useState(false)
  const theme = useTheme()
  const container = useThemeContainer()
  return <Panel title="表单与反馈" className="eu-review-frame">
    <Form className="eu-review-grid" validationBehavior="aria" onSubmit={e => { e.preventDefault(); setSaved(true) }}>
      <ComboBox><Label>城市</Label><ComboBox.InputGroup><Input placeholder="选择或输入" /><ComboBox.Trigger /></ComboBox.InputGroup>
        <ComboBox.Popover><ListBox>{['香港', '上海', '成都'].map(city => <ListBox.Item key={city} id={city} textValue={city}>{city}<ListBox.ItemIndicator /></ListBox.Item>)}</ListBox></ComboBox.Popover>
      </ComboBox>
      <TextField value={note} onChange={setNote} isInvalid={!note} isRequired><Label>备注</Label><TextArea />
        <Description>记录本次调整。</Description><FieldError>请填写备注</FieldError></TextField>
      <RadioGroup defaultValue="full"><Label>输出质量</Label>{[['full', '原图'], ['small', '预览'], ['off', '不可用']].map(([key, label]) =>
        <Radio key={key} value={key} isDisabled={key === 'off'}><Radio.Content><Radio.Control><Radio.Indicator /></Radio.Control>{label}</Radio.Content></Radio>)}</RadioGroup>
      <CheckboxGroup defaultValue={['caption']}><Label>导出内容</Label>
        {[['caption','图注'], ['watermark','水印']].map(([key,label]) =>
          <Checkbox key={key} value={key}><Checkbox.Content><Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>{label}</Checkbox.Content></Checkbox>)}
      </CheckboxGroup>
      <Separator />
      <ProgressBar value={value}><Label>导出进度</Label><ProgressBar.Output /><ProgressBar.Track><ProgressBar.Fill /></ProgressBar.Track></ProgressBar>
      <ButtonGroup aria-label="调整进度" variant="secondary"><Button onPress={() => setValue(25)}>25%</Button><Button onPress={() => setValue(75)}>75%</Button></ButtonGroup>
      <Skeleton style={{ width: '65%', height: '1rem', borderRadius: 6 }} aria-label="缩略图载入中" />
      <div className="eu-review-line"><Chip><Chip.Label>校样</Chip.Label></Chip>
        {(['neutral','success','warning','danger','info'] as const).map(tone => <StatusBadge key={tone} tone={tone}>{tone}</StatusBadge>)}</div>
      <Tooltip delay={0}>
        <Button type="submit" isDisabled={!note}>保存备注</Button>
        <Tooltip.Content>保存当前备注</Tooltip.Content>
      </Tooltip>
      {saved && <Notice title="已保存" tone="success">{note}</Notice>}
      <output data-theme-probe>{theme.resolvedMode} / {theme.accent} / {theme.density} / {container?.matches('.eu-theme') ? '主题浮层宿主' : '等待宿主'}</output>
    </Form>
  </Panel>
}

function MotionContents() {
  const [revision, setRevision] = useState(1)
  const [swapped, setSwapped] = useState(false)
  const [beamVisible, setBeamVisible] = useState(true)
  const items = swapped ? ['排版', '原图', '校样'] : ['原图', '排版', '校样']
  const reduced = useReducedMotionPreference()
  return <Panel title="导出版本" className="eu-review-frame"><div className="eu-review-grid">
    <Reveal><p>已归档 <AnimatedNumber value={revision} /> 份</p></Reveal>
    <StaggerList aria-label="校样状态">{items.map(item => <span key={item}>{item} v{revision}</span>)}</StaggerList>
    <ContentTransition stateKey={revision}><p>当前版本 {revision}</p></ContentTransition>
    <div className="eu-review-beam">{beamVisible && <BorderBeam />}版本预览</div>
    <div className="eu-review-line"><Button onPress={() => setRevision(r => r + 1)}>生成下一版</Button>
      <Button variant="secondary" onPress={() => setSwapped(value => !value)}>调换前两项</Button>
      <Button variant="ghost" aria-pressed={beamVisible} onPress={() => setBeamVisible(value => !value)}>边框效果</Button></div>
    <output>{reduced ? '减少动态' : '常规动态'}</output>
  </div></Panel>
}
// The extended delay lets the keyboard reach a control before its entrance.
function MotionDraft({ glass }: { glass: boolean }) {
  const { resolvedMode } = useTheme()
  const [revision, setRevision] = useState(1)
  const [open, setOpen] = useState(false)
  const [place, choose] = useState('本地相册')
  const Action = glass ? GlassButton : Button
  const Editor = glass ? GlassField : Field
  const form = <div className="eu-review-frame eu-review-grid">
    <ContentTransition stateKey={revision}>
      <Editor label="版本备注" defaultValue={'第 ' + revision + ' 版'} />
    </ContentTransition>
    <Action onPress={() => setOpen(value => !value)} aria-expanded={open}>归档位置</Action>
    {open && <>
      <Reveal delay={1.5}><Action onPress={() => choose('本地相册')}>本地相册</Action></Reveal>
      <StaggerList delay={1.5} aria-label="其他位置">
        {['云端相册', '共享相册'].map(name => <Action key={name} onPress={() => choose(name)}>{name}</Action>)}
      </StaggerList>
    </>}
    <div className="eu-review-beam">
      {revision > 1 && <BorderBeam initialOffset={25} reverse duration={8} />}
      <output>保存到{place}</output>
    </div>
    <Action onPress={() => setRevision(n => n + 1)}>生成下一版</Action>
  </div>
  return glass ? <GlassTheme mode={resolvedMode} className="eu-review-glass">{form}</GlassTheme> : form
}

export function MotionCase() {
  const draft = new URLSearchParams(location.search).get('draft')
  return <MotionProvider>{draft ? <MotionDraft glass={draft === 'glass'} /> : <MotionContents />}</MotionProvider>
}

export function GlassStates({ mode, effects }: { mode: 'light' | 'dark'; effects: boolean }) {
  const [choice, choose] = useState('first')
  const switchId = useId()
  const [pending, setPending] = useState(false)
  return <GlassTheme mode={mode} effects={effects} className="eu-review-glass"><GlassSurface className="eu-review-frame eu-review-grid">
    <GlassField label="标题" required description="限当前项目" defaultValue="潮汐" />
    <GlassField label="来源" readOnly defaultValue="归档" /><GlassField label="锁定字段" disabled defaultValue="锁定" />
    <GlassSelect label="尺寸" required defaultValue="" error="请选择尺寸"><option value="">选择尺寸</option><option>大图</option></GlassSelect>
    <GlassSegmented label="版本" value={choice} onChange={choose} options={[{ value:'first', label:'初版' },{ value:'locked', label:'封存', disabled: true },{ value:'last', label:'终稿' }]} />
    <div className="eu-review-line"><GlassSwitch id={switchId} label="等待保存" checked={pending} onCheckedChange={setPending} /><label htmlFor={switchId}>等待保存</label></div>
    <div className="eu-review-line"><GlassTooltipGroup>
      <GlassTooltip label="保存当前版本"><GlassButton pending={pending} variant="primary">保存</GlassButton></GlassTooltip>
      <GlassTooltip label="查看选中版本"><GlassButton variant="outline">查看</GlassButton></GlassTooltip>
    </GlassTooltipGroup><GlassButton isDisabled>禁用</GlassButton></div>
  </GlassSurface></GlassTheme>
}
