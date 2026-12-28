import { collections } from './gallery-inventory.mjs'
// Map public exports to the actual rendered program used for inspection.
// Keep cases explicit so adding an export cannot silently skip visual review.
export const coverage = [
  ['foundations','嵌套导航、命令、选择、折叠和图文详情','Sidebar Command Toggle ToggleGroup Collapsible Table Item Typography DirectionProvider useDirection'],
  ['glass-foundations','玻璃导航、命令、选择、折叠和图文详情','GlassSidebar GlassCommand GlassToggle GlassToggleGroup GlassCollapsible GlassTable GlassItem GlassTypography GlassDirectionProvider useGlassDirection'],
  ['default-notes','填写多行说明和分享选项','TextArea'],
  ['default-toast','重要操作确认、通知与撤销、历史记录','ToastProvider useToast useToastHistory'],
  ['default-scroll','用键盘滚动最近影集','ScrollArea'],
  ['glass-glass-notes','编辑多行说明与复选项','GlassTextArea GlassCheckbox'],
  ['glass-glass-tabs','焦点移动和独立内容面板','GlassTabs'],
  ['glass-glass-popover','编辑、保存、关闭及回焦','GlassPopover'],
  ['glass-glass-toast','重要操作确认、通知与撤销、历史记录','GlassToastProvider useGlassToast useGlassToastHistory'],
  ['glass-glass-scroll','用键盘滚动最近影集','GlassScrollArea'],
  ['default-menu','点更多或右键点击照片。键盘聚焦照片后按 Shift + F10。','ActionMenu ContextMenu'],
  ['default-table','按列排序，选择的影集在重新排序后仍保持勾选。','DataTable'],
  ['default-dates','可直接键入年月日，或用方向键在月历上选取日期。','Calendar DatePicker'],
  ['default-navigation','层级链接、键盘提示与受控翻页','Breadcrumb Pagination Kbd'],
  ['glass-glass-menu','点更多或右键点击照片。键盘聚焦照片后按 Shift + F10。','GlassActionMenu GlassContextMenu'],
  ['glass-glass-table','按列排序，选择的影集在重新排序后仍保持勾选。','GlassDataTable'],
  ['glass-glass-dates','可直接键入年月日，或用方向键在月历上选取日期。','GlassCalendar GlassDatePicker'],
  ['glass-glass-navigation','玻璃层级链接、键盘提示与受控翻页','GlassBreadcrumb GlassPagination GlassKbd'],
  ['inline-and-global','页内筛选、全局搜索与回焦','FocusSearch SpotlightSearch'],
  ['glass-inline-and-global','羽化开口、双表面搜索与结果选择','GlassFocusSearch GlassSpotlightSearch'],
  ['default-accordion','开合与键盘焦点','Accordion'],
  ['default-card','卡片、头像与关注状态','Avatar Card'],
  ['default-buttons','普通、禁用、等待与完成','Button Spinner'],
  ['default-selection','复选、复选组与开关','Checkbox Switch ToggleField'],
  ['default-tabs','切换页签和内容','Tabs'],
  ['default-slider','拖动和方向键调节','Slider'],
  ['default-select','打开下拉、选择末项并回焦','Select SelectField'],
  ['default-fields','编辑、只读、禁用和错误','Field FieldGroup'],
  ['default-popover','相邻提示的交接、悬浮面板与回焦','Popover TooltipGroup'],
  ['default-modal','输入、取消和确认','Modal'],
  ['default-feedback','保存、警告和失败反馈','Notice StatusBadge'],
  ['default-skeleton','加载时保留形状，减少动效时停止扫光','Skeleton'],
  ['controls','输入搜索、键盘单选、成组按钮、校验和进度','ButtonGroup CheckboxGroup Chip ComboBox Description FieldError Form Input Label ListBox ProgressBar Radio RadioGroup Separator TextField Theme Tooltip useTheme useThemeContainer'],
  ['list','长文件名、筛选、加载、空、失败、重试、侧栏与详情','AppShell DataListPage DetailDrawer Drawer EmptyState PageHeader SearchInput'],
  ['settings','表单、只读字段、等待、失败、重置和保存','Panel SettingRow SettingsPage'],
  ['default-cover-sample','受控封面表单；展厅样板提供弹窗和抽屉','DialogPanel'],
  ['default-resizable','分栏初始高度、拖动与键盘调整','ResizablePanelGroup ResizablePanel ResizableHandle'],
  ['motion','入场、串行显示、数字、打断切换与减少动效','MotionProvider useReducedMotionPreference Reveal StaggerList AnimatedNumber ContentTransition BorderBeam'],
  ['glass-glass-buttons','轮廓、主操作、禁用和等待','GlassButton'],
  ['glass-glass-fields','输入、说明、只读与错误','GlassField'],
  ['glass-glass-select','原生选择与增强菜单','GlassSelect'],
  ['glass-glass-switch','点击文字、触控和键盘切换','GlassSwitch'],
  ['glass-glass-slider','指针、方向键与触控滑动','GlassSlider'],
  ['glass-glass-segmented','选中镜片、禁用项与方向键','GlassSegmented GlassSelection'],
  ['glass-glass-dialog','输入、退出、快速重开与回焦','GlassDialog'],
  ['glass-glass-tooltip','悬停与聚焦提示','GlassTooltip'],
  ['glass','相邻触发器复用悬停气泡，键盘移交说明并关闭','GlassTooltipGroup'],
  ['glass-glass-surface','镜片、明暗、静态材质及减少动效','GlassTheme GlassSurface'],
  ['glass-glass-skeleton','玻璃占位、扫光与减少动效','GlassSkeleton'],
]

export const cases = {
  foundations:'影集工作区', 'glass-foundations':'玻璃影集工作区',
  'inline-and-global':'默认聚焦搜索','glass-inline-and-global':'玻璃聚焦搜索',
  controls:'表单与反馈', list:'资料列表与导航', settings:'项目设置', motion:'状态动效', glass:'玻璃控件状态',
  starter:'注册表设置页', 'paged-list':'注册表分页列表', 'guide-default':'默认接入指南','guide-glass':'玻璃接入指南','manual-default':'手册 · 默认字段',
  'manual-glass':'手册 · 玻璃表单与浮层','manual-layout':'手册 · 分栏','readme-readme-1':'README · 默认设置','readme-readme-2':'README · 玻璃设置',
  'default-cover-sample':'默认影集表单','glass-cover-sample':'玻璃影集表单',
}
const titles = { notes:'多行输入与复选', toast:'确认与通知', scroll:'滚动区域', buttons:'按钮', fields:'字段', selection:'选择控件', select:'下拉选择', tabs:'页签', slider:'滑块', card:'卡片与头像', popover:'提示与浮层',
  modal:'弹窗', feedback:'反馈', accordion:'折叠项', resizable:'可调分栏', switch:'开关', segmented:'分段选择', surface:'材质卡片', dialog:'玻璃弹窗', sheet:'浮动抽屉', tooltip:'提示', skeleton:'骨架加载', menu:'操作菜单', table:'数据表格', dates:'日历与日期选择', navigation:'分页导航' }
for (const [skin, collection] of Object.entries(collections)) {
  for (const id of collection.ids) {
    cases[skin + '-' + id] = (skin === 'glass' ? '玻璃' : '默认') + ' · ' + titles[id.replace(/^glass-/, '')]
  }
}
