import { readFileSync } from 'node:fs'

import { keywords } from './catalog-search.mjs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const own = { name: 'Ethen UI', version: pkg.version, license: 'GPL-3.0-only' }
const hero = { name: 'HeroUI', version: pkg.dependencies['@heroui/react'], license: 'Apache-2.0' }
const textAreaControls = 'characterLimit 允许超限，maxLength 是硬限制。counterMode 默认 always，warning 在剩余不超过 10% 时提示。resize 支持 vertical（默认）、horizontal、both 和 none。'
const primitives = {
  Accordion: '可展开的分组内容 disclosure accordion', Avatar: '用户或团队头像 avatar',
  Button: '点击、提交、等待与禁用操作 button action pending', ButtonGroup: '相关操作组 button group',
  Card: '需要自定义复合结构的内容卡片 card', Checkbox: '独立或多选确认 checkbox',
  CheckboxGroup: '带共同标签的一组复选项 checkbox group', Chip: '紧凑标签或可交互标签 chip',
  ComboBox: '带输入与建议项的选择 combobox autocomplete', Description: '控件说明 description',
  Drawer: '需要自定义结构的抽屉 overlay drawer', FieldError: '关联字段的错误提示 field error',
  Form: '原生表单语义和字段验证 form validation', Input: '自定义 TextField 内部输入 input',
  Label: '关联控件的可访问标签 label', ListBox: 'Select 和 ComboBox 的可选项目 listbox',
  Modal: '需要阻塞当前任务的模态交互 overlay modal dialog', Popover: '锚定触发器的浮层 overlay popover',
  ProgressBar: '有明确完成度的任务进度 progress', Radio: 'RadioGroup 内的单选项 radio',
  RadioGroup: '少量互斥选择 radio group', Select: '需要自定义复合结构的选择器 select',
  Separator: '内容分区的语义分隔 separator', Skeleton: '布局已知的加载占位 skeleton',
  Slider: '有范围的数值输入 slider', Spinner: '未知完成度的等待 spinner loading',
  Switch: '自定义组合内的即时布尔切换 switch toggle', Tabs: '同一上下文内互斥的内容视图 tabs',
  TextArea: '多行文本输入、字数提醒与尺寸调整 textarea', TextField: '自定义字段结构与状态 text field',
  Tooltip: '辅助说明，不能作为控件唯一标签 tooltip',
}
const kebab = name => name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
function entry(name, category, path, useWhen, options = {}) {
  const terms = keywords[name === 'GlassDialog' ? 'DialogPanel' : name.replace(/^Glass/, '')]
  return { name, library: path === 'glass' ? 'glass' : 'default', category, status: 'available', import: '@ethengod/ui' + (path ? '/' + path : ''), styles: [path === 'glass' ? '@ethengod/ui/glass.css' : '@ethengod/ui/styles.css'], useWhen, ...(terms && { keywords: terms }),
    source: own, sourcePath: path ? `src/${path}/index.${path === 'layout' ? 'tsx' : 'ts'}` : 'src/components/index.ts',
    docs: category === 'recipe' ? 'RECIPES.md' : 'COMPONENTS.md', ...options }
}
function feedbackAndScroll(library) {
  const path = library === 'glass' ? 'glass' : ''
  const prefix = path ? 'Glass' : ''
  const theme = prefix + 'Theme'
  const provider = prefix + 'ToastProvider'
  const hook = 'use' + prefix + 'Toast'
  const scroll = prefix + 'ScrollArea'
  return [
    entry(provider, 'provider', path, '临时通知队列与可撤销操作 toast notifications', {
      sourcePath: path ? 'src/glass/toast.tsx' : 'src/components/toast.tsx',
      example: '<' + provider + '>{children}</' + provider + '>',
      constraints: ['放在 ' + theme + ' 内，由后代调用 ' + hook + '。同一主题通常只放一处。'],
    }),
    entry(hook, 'hook', path, '发送、更新和关闭操作通知，跟随异步任务显示结果 toast promise', {
      sourcePath: 'src/components/toast-host.tsx',
      example: 'const toast = ' + hook + '()',
      constraints: ['需要 ' + provider + '。add 返回 id，update 局部更新，close 可关闭指定消息或全部，promise 保留原始结果与异常。'],
    }),
    entry(hook + 'History', 'hook', path, '查看最近的通知记录 toast history', {
      sourcePath: 'src/components/toast-history.tsx',
      example: 'const records = ' + hook + 'History()',
      constraints: [provider + ' 传入 historyDuration（毫秒）按时间保留只读记录，可选 historyLimit 限定条数。默认关闭。'],
    }),
    entry(scroll, 'composition', path, '在有限高度或宽度内滚动长内容 scroll area', {
      source: { name: 'Desktop-UI-Kit', revision: '6e2c8a657069e7e8a73dc69a2fae6f25241def5b', license: 'GPL-3.0-only' },
      sourcePath: 'src/components/scroll-area.tsx',
      example: '<' + scroll + ' label="最近影集" style={{ maxHeight: 160 }}>{children}</' + scroll + '>',
      constraints: ['独立使用时传入 label，限定外框尺寸。resetKey 变化只回到纵向起点。'],
    }),
  ]
}
function ownedComponents(glass) {
  const prefix = glass ? 'Glass' : ''
  return [
    ['Sidebar', 'sidebar', '侧栏导航、嵌套分组、图标折叠和状态记忆 sidebar navigation', '<@Sidebar label="空间" items={[{id:"home",label:"主页",href:"/"}]} />'],
    ['Command', 'command', '页内命令、分组筛选、快捷键与子命令 command palette', '<@Command label="命令" items={commands} onSelect={run} />'],
    ['Toggle', 'toggle', '独立可按下按钮，表达开关状态 toggle pressed', '<@Toggle defaultPressed>收藏</@Toggle>'],
    ['ToggleGroup', 'toggle', '单选、多选、可取消和垂直排列 toggle group', '<@ToggleGroup label="格式" multiple options={options} />'],
    ['Collapsible', 'disclosure', '独立折叠内容和自定义触发文本 disclosure collapsible', '<@Collapsible trigger="详情">{children}</@Collapsible>'],
    ['Table', 'content', '自行组合标题、表头、单元格和表尾的语义表格 table', '<@Table><@Table.Caption>影集</@Table.Caption><@Table.Body>{rows}</@Table.Body></@Table>'],
    ['Item', 'content', '带媒体、描述与操作的列表项 item media actions', '<@Item title="山野" description="18 张" actions={actions} />'],
    ['Typography', 'content', '标题、正文、引用、列表和已渲染的 Markdown 排版 typography prose', '<@Typography reading>{children}</@Typography>'],
    ['DirectionProvider', 'direction', '为区域、嵌套主题及浮层设置 RTL 或 LTR 方向 direction', '<@DirectionProvider dir="rtl">{children}</@DirectionProvider>', 'provider'],
    ['useDirection', 'direction', '读取最近方向提供者的文本方向 rtl ltr', 'const dir = use@Direction()', 'hook'],
  ].map(([name, file, description, example, category]) =>
    entry(name === 'useDirection' ? 'use' + prefix + 'Direction' : prefix + name, category ?? 'composition',
      glass ? 'glass' : '', description, {
        sourcePath: 'src/primitives/' + file + '.tsx', example: example.replaceAll('@', prefix),
        ...(glass && {status:'experimental', constraints:['在 GlassTheme 内使用，保留静态回退。']}),
      }))
}
const items = [
  ...Object.entries(primitives).map(([name, useWhen]) => entry(name, 'primitive', '', useWhen, {
    source: hero, api: 'upstream-compound', upstreamDocs: `node_modules/@heroui/react/docs/components/${name === 'Radio' ? 'radio-group' : kebab(name)}.md`,
    constraints: name === 'TextArea' ? [textAreaControls] : ['使用已安装的 HeroUI v3 复合 API；不要套用 v2 或其他库的 props。'],
  })),
  entry('TooltipGroup', 'composition', '', '相邻工具按钮的连续提示 tooltip group toolbar', { sourcePath: 'src/components/tooltip-group.tsx', example: '<TooltipGroup><TooltipGroup.Item label="复制正文"><Button>复制</Button></TooltipGroup.Item><TooltipGroup.Item label="下载文件"><Button>下载</Button></TooltipGroup.Item></TooltipGroup>' }),
  entry('Field', 'composition', '', '常规单行表单字段，标签、说明和错误 text input form', { example: '<Field label="名称" name="name" value={name} onValueChange={setName} />' }),
  entry('FieldGroup', 'composition', '', '有组名的原生表单分组 fieldset legend form', { sourcePath: 'src/components/field-group.tsx', example: '<FieldGroup legend="基本资料"><Field label="名称" name="name" /></FieldGroup>' }),
  entry('ActionMenu', 'composition', '', '触发下拉动作 操作菜单 dropdown menu', { source: own, status: 'available', sourcePath: 'src/collections/menu.tsx', example: '<ActionMenu label="操作" trigger={<Button>更多</Button>} items={items} onAction={run} />' }),
  entry('ContextMenu', 'composition', '', '右键或键盘打开操作菜单 context menu', { source: own, status: 'available', sourcePath: 'src/collections/menu.tsx', example: '<ContextMenu label="操作" items={items} onAction={run}>照片</ContextMenu>' }),
  entry('DataTable', 'composition', '', '按列排序与按行勾选 数据表格 sortable table', { source: own, status: 'available', sourcePath: 'src/collections/table.tsx', example: '<DataTable label="影集" rows={rows} columns={columns} getRowKey={row => row.id} getRowLabel={row => row.name} />' }),
  entry('Calendar', 'composition', '', '按月浏览并选择单日 日历 calendar', { source: own, status: 'available', sourcePath: 'src/collections/dates.tsx', example: '<Calendar label="日历" value={date} onChange={setDate} />' }),
  entry('DatePicker', 'composition', '', '可输入或从日历选择的日期字段 date picker', { source: own, status: 'available', sourcePath: 'src/collections/dates.tsx', example: '<DatePicker label="日期" name="date" defaultValue="2026-12-18" />' }),
  entry('Breadcrumb', 'composition', '', '层级路径与上级导航 面包屑 breadcrumb', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<Breadcrumb ancestors={[{label:"影集", href:"/albums"}]} current="山野" />' }),
  entry('Pagination', 'composition', '', '按页查看记录 分页 pagination', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<Pagination page={page} pageCount={pages} onPageChange={setPage} />' }),
  entry('Kbd', 'composition', '', '展示键盘按键与快捷键提示 键帽 keyboard kbd', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<Kbd>Enter</Kbd>' }),
  ...feedbackAndScroll('default'),
  entry('DialogPanel', 'composition', '', '自带标题和操作区的受控弹窗或右侧抽屉 modal dialog drawer', { sourcePath: 'src/components/dialog-panel.tsx', constraints: ['重要确认使用 role="alertdialog"，默认忽略遮罩点击。给取消操作设置 autoFocus。'], example: '<DialogPanel variant="sheet" open={open} onOpenChange={setOpen} title="设置">{children}</DialogPanel>' }),
  entry('ToggleField', 'composition', '', '带标签和说明的布尔偏好设置 settings switch', { example: '<ToggleField label="启用通知" isSelected={enabled} onChange={setEnabled} />' }),
  entry('SelectField', 'composition', '', '普通单选字段，统一标签与错误 single select', { example: '<SelectField label="语言" items={[{id:"zh",label:"中文"}]} value={language} onValueChange={setLanguage} />', constraints: ['value 与 onValueChange 使用 string | null；不是 selectedKeys。'] }),
  entry('FocusSearch', 'composition', '', '页内聚焦搜索、建议列表与内容筛选 inline focus search', {
    sourcePath: 'src/components/search.tsx', example: '<FocusSearch value={query} matches={filteredItems} onValueChange={setQuery} />',
  }),
  entry('SpotlightSearch', 'composition', '', '快捷键唤起独立搜索面板 global command search', {
    sourcePath: 'src/components/search.tsx', example: '<SpotlightSearch items={items} onSelect={openItem} />',
  }),
  entry('SearchInput', 'composition', '', '搜索文本与清除 search clear', { example: '<SearchInput label="搜索项目" value={query} onValueChange={setQuery} />' }),
  entry('Panel', 'composition', '', '页面内容分区与设置分组 panel settings', { example: '<Panel title="基本设置">{children}</Panel>' }),
  entry('SettingRow', 'composition', '', '左侧说明右侧控件的设置行 settings row', { constraints: ['没有独立标签的控件使用 render children 的 labelId / descriptionId。'] }),
  entry('StatusBadge', 'composition', '', '状态文本与语义颜色 status badge', { example: '<StatusBadge tone="success">已同步</StatusBadge>' }),
  entry('Notice', 'composition', '', '成功、说明、警告或错误反馈 notice alert status', { example: '<Notice tone="danger" title="保存失败">{error}</Notice>' }),
  entry('EmptyState', 'composition', '', '无数据与无匹配结果 empty state', { example: '<EmptyState title="没有匹配的项目" description="试试其他关键词" />' }),
  entry('PageHeader', 'composition', '', '统一页面标题说明和操作 page header', { example: '<PageHeader title="设置" description="管理工作空间偏好" />' }),
  entry('Theme', 'provider', '', '默认风格的明暗、颜色、密度与弹层作用域 default theme portal', { sourcePath: 'src/theme.tsx', docs: 'DESIGN.md', example: '<Theme mode="system" accent="blue" density="comfortable">{children}</Theme>', constraints: ['不要对 Theme 或祖先应用 transform/filter；固定弹层需要可靠的包含块。'] }),
  entry('useTheme', 'hook', '', '读取最近 Theme 的解析模式和减少动画偏好 theme preference', { sourcePath: 'src/theme.tsx', docs: 'DESIGN.md' }),
  entry('useThemeContainer', 'hook', '', '自定义第三方浮层接入当前 Theme 的容器 portal container', { sourcePath: 'src/theme.tsx', docs: 'DESIGN.md' }),
  entry('AppShell', 'recipe', 'recipes', '应用框架，侧栏、导航、顶栏和窄窗菜单 app shell navigation', { constraints: ['items、activeItem、onNavigate 由应用管理；不绑定路由库。'] }),
  entry('SettingsPage', 'recipe', 'recipes', '设置页面，修改、校验、提交、失败与重置 settings save form', { examplePath: 'registry/settings-starter.tsx', constraints: ['已包含 form，不能嵌套 form。','业务管理 dirty、pending、onSave、onReset 和错误。'] }),
  entry('DataListPage', 'recipe', 'recipes', '常规数据列表，文本搜索、单字段筛选、后台刷新 list search filter refreshing', { constraints: ['内存筛选，不提供虚拟滚动或服务端分页。','renderItem 内不嵌套按钮、链接或输入；整行已是打开详情的按钮。'] }),
  entry('DetailDrawer', 'recipe', 'recipes', '列表详情与局部编辑，带主题的右侧抽屉 overlay detail drawer', { constraints: ['受控 open 与 onOpenChange；业务负责内容与提交。'] }),
  ...['ResizablePanelGroup', 'ResizablePanel', 'ResizableHandle'].map(name => entry(name, 'layout', 'layout', '可拖动且支持键盘的可调整分栏 resizable panels split', {
    constraints: ['orientation 选择方向。数字表示像素，百分比用字符串。','只在需要可调整分栏时导入 /layout。'],
  })),
  entry('MotionProvider', 'provider', 'motion', '统一动效偏好，尊重系统、Theme 和 GlassTheme reduced motion', { constraints: ['reducedMotion 可选 user 或 always。系统或主题已要求减少动效时保持静止。', '默认风格用 styles.css，液态玻璃用 glass.css。两份样式都包含按需动效所需的规则。'] }),
  entry('useReducedMotionPreference', 'hook', 'motion', '自定义动效读取统一偏好 reduced motion preference'),
  entry('Reveal', 'motion', 'motion', '短距离进入视口的入场反馈 reveal enter', { example: '<Reveal><Panel title="概览">{children}</Panel></Reveal>' }),
  entry('StaggerList', 'motion', 'motion', '少量项目的依次出现 stagger list', { constraints: ['避免用于高频更新或大量数据；额外交错延迟上限 240ms。'] }),
  ...[
    ['AnimatedNumber', '数字变化的连续反馈 animated number counter', 'animated-number.tsx'],
    ['ContentTransition', '已存在区域内不同状态的内容过渡 content transition', 'content-transition.tsx'],
  ].map(([name, useWhen, file]) => entry(name, 'motion', 'motion', useWhen, { sourcePath: `src/motion/${file}`, source: { name: 'Motion Primitives', revision: '120f64f6ca60348e251f929e9c81f11ccbe45eda', license: 'MIT' } })),
  entry('BorderBeam', 'motion', 'motion', '少量强调卡片的可选边缘光效 decorative border beam', { sourcePath: 'src/motion/border-beam.tsx', source: { name: 'Magic UI', revision: '1278d872938a718a27fd026da314f3c0f48d85e6', license: 'MIT' }, constraints: ['装饰用途；不能承载状态或唯一信息。','离屏、隐藏与减少动画时停止。'] }),
  ...feedbackAndScroll('glass'),
  ...[
    ['GlassTheme', '液态玻璃风格的独立主题、浮层容器与可选交互运行时 glass theme', { example: '<GlassTheme mode="system" motion="system">{children}</GlassTheme>', constraints: ['独立使用时只需 glass.css；mode 不自动继承外层 Theme，联动时显式传入。'] }],
    ['GlassButton', '液态玻璃按钮，主要、描边、轻量与等待状态 glass button action', { example: '<GlassButton onPress={save} pending={pending}>保存</GlassButton>', constraints: ['使用 onPress、isDisabled；等待状态首选 pending，也兼容 React Aria 的 isPending，两者任一为 true 时进入等待状态。以公开类型为准。'] }],
    ['GlassField', '液态玻璃风格单行输入、标签、说明与错误 glass input field form', { example: '<GlassField label="名称" value={name} onChange={event => setName(event.currentTarget.value)} />', constraints: ['使用原生 input 的 value/defaultValue、onChange、disabled、required；不是 onValueChange。'] }],
    ['GlassTextArea', '玻璃多行文本输入与字段说明 glass textarea', {
      source: own, sourcePath: 'src/glass/fields.tsx', status: 'available',
      example: '<GlassTextArea label="照片说明" name="note" characterLimit={80} value={note} onChange={event => setNote(event.target.value)} />',
      constraints: [textAreaControls, '使用原生 textarea 的 rows、name、required、disabled 和 onChange 事件。'],
    }],
    ['GlassCheckbox', '玻璃表单复选、独立确认与混合状态 glass checkbox', {
      source: own, sourcePath: 'src/glass/fields.tsx', status: 'available',
      example: '<GlassCheckbox label="附上说明" checked={share} onCheckedChange={setShare} />',
      constraints: ['checked 接受布尔值或 mixed，onCheckedChange 只返回布尔值。即时偏好使用 GlassSwitch。'],
    }],
    ['GlassSelect', '液态玻璃下拉选择，支持独立菜单材质 glass select dropdown', { example: '<GlassSelect label="语言" value={language} onChange={event => setLanguage(event.currentTarget.value)}><option value="zh">中文</option><option value="en">English</option></GlassSelect>', constraints: ['children 使用 option，onChange 接收原生 change 事件。description 与 error 关联原生 select，ref 指向 select。','增强下拉材质依赖浏览器的 base-select 支持；不支持时保留原生选择器。'] }],
    ['GlassSwitch', '液态玻璃即时布尔切换 glass switch toggle settings', { example: '<GlassSwitch label="启用通知" checked={enabled} onCheckedChange={setEnabled} />', constraints: ['label 是可访问名称。可见标签通过 htmlFor 关联开关的 id。','使用 checked/defaultChecked、onCheckedChange(boolean)、disabled、pending；不要混用 ToggleField 的 isSelected。'] }],
    ['GlassSlider', '带液态玻璃拇指的范围数值输入 glass slider range', { example: '<GlassSlider label="音量" value={volume} onValueChange={setVolume} min={0} max={100} unit="%" />', constraints: ['value 与 onValueChange 使用 number；min/max/step 沿用原生数值语义。标签可用 hideLabel 隐藏，仍须提供 label。'] }],
    ['GlassSegmented', '单块玻璃选中层跟随的互斥选择 glass segmented selection', { example: '<GlassSegmented label="视图" value={view} onChange={setView} options={[{value:"list",label:"列表"},{value:"grid",label:"网格"}]} />', constraints: ['选项使用 value/label/disabled；onChange 接收选项值。'] }],
    ['GlassTabs', '带独立内容面板的玻璃页签 glass tabs', {
      source: own, sourcePath: 'src/glass/tabs.tsx', status: 'available',
      example: '<GlassTabs label="工作区" items={items} value={tab} onValueChange={setTab} />',
      constraints: ['items 提供唯一 value、label、content 和可选 disabled。仅选择一个值时使用 GlassSegmented。'],
    }],
    ['GlassPopover', '锚定按钮的交互式玻璃浮层 glass popover', {
      source: own, sourcePath: 'src/glass/popover.tsx', status: 'available',
      example: '<GlassPopover label="编辑" trigger={<GlassButton>编辑</GlassButton>}>{children}</GlassPopover>',
      constraints: ['trigger 传入单个 GlassButton。可用函数子节点接收 close。仅作说明时使用 GlassTooltip。'],
    }],
    ['GlassDialog', '液态玻璃弹窗或四边留空的圆角抽屉 glass modal dialog drawer sheet', { example: '<GlassDialog title="详情" variant="sheet" trigger="打开详情">{children}</GlassDialog>', constraints: ['重要确认使用 role="alertdialog"，默认忽略遮罩点击，焦点优先进入取消按钮。','trigger 可省略；提供时是按钮内容（文字或图标片段），不能传入另一个 button。','variant 为 dialog 或 sheet；受控时配合 open 与 onOpenChange，省略 trigger 可接外部触发器。','className 作用于材质面板；hideFooter 隐藏内置页脚，closeButtonLabel 命名右上关闭按钮。','嵌套时可用 portalContainer 指向未变形且带同一玻璃主题的稳定宿主，两层共同使用。'] }],
    ['GlassTooltipGroup', '相邻液态玻璃提示共用镜片 glass tooltip group', { sourcePath: 'src/components/tooltip-group.tsx', example: '<GlassTooltipGroup><GlassTooltip label="复制正文"><GlassButton>复制</GlassButton></GlassTooltip><GlassTooltip label="下载文件"><GlassButton>下载</GlassButton></GlassTooltip></GlassTooltipGroup>' }],
    ['GlassTooltip', '液态玻璃辅助说明浮层 glass tooltip', { example: '<GlassTooltip label="保存更改"><GlassButton>保存</GlassButton></GlassTooltip>', constraints: ['children 提供一个可聚焦触发器；提示不能代替控件自身标签。'] }],
    ['GlassFocusSearch', '玻璃页内聚焦搜索、建议列表与筛选 glass inline search', {
      source: own, sourcePath: 'src/glass/search.tsx', example: '<GlassFocusSearch value={query} matches={filteredItems} onValueChange={setQuery} />',
    }],
    ['GlassSpotlightSearch', '两个独立玻璃表面的全局搜索 glass command search', {
      source: own, sourcePath: 'src/glass/search.tsx', example: '<GlassSpotlightSearch items={items} onSelect={openItem} />',
    }],
    ['GlassActionMenu', '触发下拉动作 操作菜单 dropdown menu', { source: own, status: 'available', sourcePath: 'src/collections/menu.tsx', example: '<GlassActionMenu label="操作" trigger={<GlassButton>更多</GlassButton>} items={items} onAction={run} />' }],
    ['GlassContextMenu', '右键或键盘打开操作菜单 context menu', { source: own, status: 'available', sourcePath: 'src/collections/menu.tsx', example: '<GlassContextMenu label="操作" items={items} onAction={run}>照片</GlassContextMenu>' }],
    ['GlassDataTable', '按列排序与按行勾选 数据表格 sortable table', { source: own, status: 'available', sourcePath: 'src/collections/table.tsx', example: '<GlassDataTable label="影集" rows={rows} columns={columns} getRowKey={row => row.id} getRowLabel={row => row.name} />' }],
    ['GlassCalendar', '按月浏览并选择单日 日历 calendar', { source: own, status: 'available', sourcePath: 'src/collections/dates.tsx', example: '<GlassCalendar label="日历" value={date} onChange={setDate} />' }],
    ['GlassDatePicker', '可输入或从日历选择的日期字段 date picker', { source: own, status: 'available', sourcePath: 'src/collections/dates.tsx', example: '<GlassDatePicker label="日期" name="date" defaultValue="2026-12-18" />' }],
    ['GlassBreadcrumb', '层级路径与上级导航 面包屑 breadcrumb', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<GlassBreadcrumb ancestors={[{label:"影集", href:"/albums"}]} current="山野" />' }],
    ['GlassPagination', '按页查看记录 分页 pagination', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<GlassPagination page={page} pageCount={pages} onPageChange={setPage} />' }],
    ['GlassKbd', '展示键盘按键与快捷键提示 键帽 keyboard kbd', { source: own, status: 'available', sourcePath: 'src/navigation/index.tsx', example: '<GlassKbd>Enter</GlassKbd>' }],
    ['GlassSkeleton', '形状已知的液态玻璃加载占位 glass skeleton', {
      status: 'available', source: own, sourcePath: 'src/glass/skeleton.tsx',
      example: '<section aria-busy="true"><GlassSkeleton style={{ width: 68, height: 68 }} /></section>',
      constraints: ['占位没有可聚焦元素，组件对辅助技术隐藏。外部区域管理 aria-busy、结果与错误。'],
    }],
    ['GlassSurface', '有背景层次的玻璃表面与内容容器 glass material surface', { example: '<GlassSurface>{children}</GlassSurface>' }],
    ['GlassSelection', '为自定义按钮组提供单块可移动玻璃选中层 glass selection', { constraints: ['常规互斥选择优先用 GlassSegmented。','底层用法将 GlassSelection 放入 position:relative 的按钮组，按钮用 aria-selected 或 aria-checked 表达选择。'] }],
  ].map(([name, useWhen, options]) => entry(name, 'glass', 'glass', useWhen, {
    status: 'experimental', styles: ['@ethengod/ui/glass.css'],
    source: { name: 'Desktop-UI-Kit', revision: '6e2c8a657069e7e8a73dc69a2fae6f25241def5b', license: 'GPL-3.0-only' },
    ...options,
    constraints: [...(options.constraints ?? []), '位于 GlassTheme 内；光学增强取决于目标浏览器，保留静态材质回退。', 'GlassTheme effects=false 或减少动画时关闭可选运行时。'],
  })),
  ...ownedComponents(false), ...ownedComponents(true),
]
export const catalog = {
  $schema: './docs/catalog.schema.json', schemaVersion: 1, package: pkg.name, version: pkg.version,
  requirements: { react: pkg.peerDependencies.react, module: 'ESM', styles: '@ethengod/ui/styles.css', stylesScope: 'default-only; use libraries[].styles for the selected library', installation: 'private-tarball' },
  libraries: [
    { id: 'default', label: '默认风格组件库', import: '@ethengod/ui', provider: 'Theme', styles: ['@ethengod/ui/styles.css'], recommended: ['Button', 'Field', 'ToggleField', 'SelectField', 'Panel', 'Modal'] },
    { id: 'glass', label: '液态玻璃风格组件库', import: '@ethengod/ui/glass', provider: 'GlassTheme', styles: ['@ethengod/ui/glass.css'], recommended: ['GlassButton', 'GlassField', 'GlassSwitch', 'GlassSelect', 'GlassSlider', 'GlassSegmented', 'GlassDialog'] },
  ],
  defaults: { library: 'default', mode: 'dark', accent: 'blue', density: 'comfortable', motion: 'system' },
  readingOrder: ['AI_INTEGRATION.md', 'DESIGN.md', 'COMPONENTS.md', 'RECIPES.md'],
  selectionRules: ['先选择 default 或 glass；已有项目保持原风格。', 'default 使用 Theme 与默认控件；glass 使用 GlassTheme 与 Glass 前缀控件。不要混用两套状态属性。', '默认风格中先找 recipe，再用 composition，最后组合 primitive；玻璃风格先找对应 Glass 控件。', 'category 是技术分类，不是第三套视觉风格；motion、layout、recipes 仅为按需技术入口。', '复用既有的业务状态、校验与请求；组件库不提供后端。', '真实导出和类型是 API 依据；不要从其他库类推参数。'],
  entries: items,
}
