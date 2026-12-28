# 组件手册

先选默认风格或液态玻璃风格，再选择对应控件。两套共用一个安装包，入口、样式和部分属性约定不同。机器索引见 `catalog.json`。

## 基础控件

下表采用默认入口名称。玻璃版从 `@ethengod/ui/glass` 导入，在名称前加 Glass，方向钩子为 `useGlassDirection`。两套共享语义和键盘处理。只使用通用部分可以安装[独立核心包](docs/CORE.md)。

| 接口 | 用法与边界 |
| --- | --- |
| Sidebar | items 接受有唯一 id 的嵌套导航项，支持 icon、badge、href、disabled。activeItem 表示当前项目。collapsed 受控，defaultCollapsed 提供初值。可选 storageKey 只记录非受控模式的折叠状态。 |
| Command | 传入 items 或使用 Command.Group 与 Command.Item。按分组、名称、关键词筛选当前层。上下键选中，Enter 进入或执行，Esc 先清空搜索，再逐级返回。输入未完成时不执行命令。Mod+K 等快捷键仅在搜索框聚焦时生效。 |
| Toggle | pressed 和 defaultPressed 对应受控与非受控。onPressedChange 返回下一状态。可用 onClick 的 preventDefault 拒绝切换。 |
| ToggleGroup | options 提供 value 和 label。required 表示必选单选，省略时允许取消并返回 null。multiple 返回数组。orientation 支持垂直排列，name 将有效选择写入表单。 |
| Collapsible | trigger 接受内容或根据 open 返回按钮内容的函数。避免再嵌套按钮。折叠时保留子树，关闭面板内的交互。 |
| Table | 用 Caption、Header、Head、Row、Body、Cell、Footer、ColGroup、Col 原生插槽组合表格。Head 表示 th，scope 由使用者设置。排序和批量选择使用 DataTable。 |
| Item | title 为主内容，media、description、actions 分别安放图像、说明和独立操作。 |
| DirectionProvider | dir 为 ltr 或 rtl。useDirection 读取最近的方向。完整包主题内的默认浮层宿主继承方向，显式外部挂载点由调用方指定方向。 |
| Typography | 对标题、正文、引用、列表、代码、表格和渲染后的 Markdown 节点排版。reading 启用阅读字体。字符串始终作为普通文本。 |

```jsx
<DirectionProvider dir="ltr">
  <Command label="照片操作" onSelect={item => run(item.id)}>
    <Command.Group label="文件">
      <Command.Item id="save" label="保存" shortcut="Mod+S" />
      <Command.Item id="export" label="导出">
        <Command.Item id="web" label="网页图片" />
      </Command.Item>
    </Command.Group>
  </Command>
</DirectionProvider>
```

## 两套接口不要混用

| 功能 | 默认风格 | 液态玻璃风格 |
| --- | --- | --- |
| 主题 | `Theme`，导入 `styles.css` | `GlassTheme`，导入 `glass.css` |
| 按钮 | `Button onPress/isDisabled/isPending` | `GlassButton onPress/isDisabled/pending` |
| 单行输入 | `Field value/onValueChange(string)` | `GlassField value/onChange(event)` |
| 多行输入 | `TextField` 内组合 `Label`、`TextArea` 和 `Description` | `GlassTextArea value/onChange(event)` |
| 复选 | `Checkbox isSelected/onChange`，半选用 `isIndeterminate` | `GlassCheckbox checked/onCheckedChange`，半选用 `checked="mixed"` |
| 标签页 | `Tabs` 和子组件 | `GlassTabs items/value/onValueChange` |
| 交互浮层 | `Popover` 和 `Popover.Dialog` | `GlassPopover trigger/label` |
| 重要确认 | `DialogPanel role="alertdialog"` | `GlassDialog role="alertdialog"` |
| 临时通知 | `ToastProvider` 和 `useToast()` | `GlassToastProvider` 和 `useGlassToast()` |
| 通知记录 | `useToastHistory()` | `useGlassToastHistory()` |
| 局部滚动 | `ScrollArea` | `GlassScrollArea` |
| 页内聚焦搜索 | `FocusSearch` | `GlassFocusSearch` |
| 全局聚焦搜索 | `SpotlightSearch` | `GlassSpotlightSearch` |
| 下拉 | `SelectField items/value/onValueChange(string \| null)` | `GlassSelect` 内写 `option`，`value/onChange(event)` |
| 开关 | `ToggleField isSelected/onChange(boolean)` | `GlassSwitch checked/onCheckedChange(boolean)` |
| 操作菜单 | `ActionMenu`、`ContextMenu` | `GlassActionMenu`、`GlassContextMenu` |
| 数据表格 | `DataTable` | `GlassDataTable` |
| 日历与日期选择 | `Calendar`、`DatePicker` | `GlassCalendar`、`GlassDatePicker` |
| 层级路径 | `Breadcrumb` | `GlassBreadcrumb` |
| 分页导航 | `Pagination` | `GlassPagination` |
| 按键提示 | `Kbd` | `GlassKbd` |
| 字段禁用 | `isDisabled` | 原生 `disabled` |

业务代码不依赖 `eu-*` 或 `dk-*` 内部选择器。需要调整布局时传 `className` 或包一层自己的容器。

## 多行输入与复选

默认风格在 `TextField` 上设置 `value` 或 `defaultValue`，内部放 `Label` 和 `TextArea`。玻璃风格直接传给 `GlassTextArea`。在 `TextArea` 或 `GlassTextArea` 上传 `characterLimit={80}`，进度环就会提示剩余字数。超过上限后仍可输入，红色数字显示超出量的绝对值，鼠标悬停和读屏会说明已超出多少。要阻止超长输入，可在 `TextField` 或 `GlassTextArea` 上使用原生 `maxLength`，两者共存时进度环按 `characterLimit` 计算。沿用原生的 UTF-16 单位，换行计一个单位。已有帮助信息与计数一同关联到输入框。未传上限时不显示计数。在两种多行输入组件上都可设置以下选项。

| 属性 | 默认值 | 选项与行为 |
| --- | --- | --- |
| `counterMode` | `"always"` | 始终显示计数。设为 `"warning"` 后，剩余量不超过 10% 时才出现黄色提示。两种模式在到达上限时都显示红色 0。 |
| `resize` | `"vertical"` | 仅调高度。`"horizontal"` 仅调宽度，`"both"` 自由调整，`"none"` 固定。悬停或聚焦后拖动圆弧，双击圆弧恢复当前可调方向的初始尺寸。宽度受父容器约束。 |

计数到四位时会展开为圆角矩形，仍显示完整数字。改宽时，局部换行沿用阅读区的文字移动。同一段后面多行一起变化时，该段新旧排版交叉淡化，其他段落独立判断。超大文本只在原生输入框内过渡字色。调整尺寸时保留滚动比例，已到文末时保持贴底。编辑、选字或开启减少动态效果时停用换行动画。内容溢出时，聚焦输入框即可看见圆头滚动条，失焦后仍可滚动。滚动条隐藏时，正文用 100ms 向行末移 2px，换行位置保持不变。按住滑块或其两侧拖动，越过边界后反向即可返回。滚轮停在调整柄上也能滚动正文。

独立复选框点击方框或聚焦后按空格切换，点文字或空白保留当前状态。默认风格在 `Checkbox.Content` 内放 `Label` 和 `Checkbox.Control`，玻璃风格传 `label`。数据表格的 `selectOnRowClick` 单独配置。

## 确认与通知

在展厅搜索「重要确认」或「撤销」，试着归档和恢复同一张影集。重要操作需要用户明确选择时，给现有的 `DialogPanel` 或 `GlassDialog` 传 `role="alertdialog"`、简短的 `title` 和描述后果的 `description`。两者都默认忽略遮罩点击，保留取消按钮和 Escape。只有确认按钮执行业务操作。`onOpenChange(false)` 也可能来自取消。普通 `role="dialog"` 默认允许点击遮罩关闭，均可通过 `isDismissable` 显式设置。

- 默认风格在 `actions` 里放 `<Button slot="close" autoFocus>取消</Button>`，再放提交按钮。
- 玻璃风格内置页脚自动聚焦「取消」。`actions` 只需传提交按钮。使用 `hideFooter` 时，自行提供可聚焦的安全操作。

在 `Theme` 里放一个 `ToastProvider`，由其子组件调用 `useToast()`。玻璃风格对应 `GlassTheme`、`GlassToastProvider` 和 `useGlassToast()`。把提供器放在切换页面或关弹窗时仍保留的位置，后代使用最近一层的队列。两套共用以下接口。

| 调用 | 行为 |
| --- | --- |
| `toast.add({ title, description, tone, action })` | 只有 `title` 必填。返回字符串 ID。传相同 `id` 可替换内容并重新计时。 |
| `toast.update(id, { title, tone })` | 局部更新同一条通知。可传 `action: undefined` 移除操作。 |
| `toast.close(id)` | 关闭指定消息。省略参数关闭当前队列全部消息。 |
| `toast.promise(task, { loading, success, error })` | 等待、成功、失败依次更新同一条消息。成功或失败文案也可用函数生成。返回的 Promise 保留业务结果或拒绝原因，调用方仍需处理异常。 |

`tone` 可选 `info`、`success`、`warning`、`danger`、`loading`。仅急需播报的消息使用 `priority="high"`。提供器默认 `timeout={5000}`，展开时可查看所有未过期的消息。显式传入 `limit` 可以限制同时显示的条数。单条 `timeout` 覆盖默认毫秒数，0 表示手动关闭。`loading` 持续到更新或关闭。可用 `label` 和 `closeLabel` 本地化通知区域和关闭按钮。

传 `action: { label: '撤销', onPress: restore }` 后，只有用户选择「撤销」才会关闭消息并调用 `restore`。超时和手动关闭都会触发 `onClose`，不会执行撤销。多条消息默认堆叠，点按最前一条的正文可展开或收起。聚焦该通知后也可按 Enter 或空格键切换。按 F6 进入通知区时也会展开。悬停或聚焦期间暂停计时，鼠标经过的消息离开后从完整时长重新计时。Tab 到达消息与操作，Escape 先收起列表，再关闭当前通知。按住通知正文时整张卡片略微缩小，后方一条会显示内容，仍不可操作。向左或向右快甩可以关闭通知。慢拖或停住再松手时按距离判断，松手前向回拉可以保留通知。回弹期间可以接着拖。直接上下拖动正文即可浏览消息。未满一屏时，整组随拉动稍微让位，松手回到原位。展开后超过一屏时，拖动可滚动，松手后可惯性滑行。在两端继续拉动有阻力，松手回弹，中途可再次按住。减少动态效果时只保留范围内的滚动。需持续阅读的错误留在字段或页内。重要操作在页面中保留恢复入口。

如页面有常驻顶栏，可在通知传送目标的祖先设置 `--eu-toast-top-inset`，例如 `:root { --eu-toast-top-inset: 76px; }`。默认值为 `0px`。两套风格的长列表都在剩余高度内滚动。展厅沿顶栏可见下缘裁切通知。长列表的上端有渐隐，到达最早一条时完整显示。

需要查看历史时给提供器设置 `historyDuration={300_000}` 保留最近 5 分钟的记录，在后代调用 `useToastHistory()` 或 `useGlassToastHistory()`。返回从新到旧的只读数组，条目类型为 `ToastRecord` 或 `GlassToastRecord`，包含 `id`、`title`、可选的 `description`、`tone` 和毫秒时间戳 `time`。相同 ID 更新一条记录。进行中的任务等待结果，关闭消息不删除记录，历史不保留操作回调。默认关闭记录。需要限定数量时可单独或同时设置 `historyLimit`。卸载提供器会清空记录。展厅的「通知记录」按时间过期，不限条数。打开记录时收起该示例的临时通知，让历史列表和窗底操作保持可见。

## 局部滚动

两个入口都支持 `label`、`className`、`style`、`dir` 和 `resetKey`。例如在 `<ScrollArea label="最近影集" className="eu-scroll-fade" style={{ maxHeight: 148 }}>` 内放入列表。`eu-scroll-fade` 为独立列表添加边框，沿可滚动方向渐隐，在玻璃主题中使用与输入框一致的材质。按住列表或拖动滑块时，折射只作用于列表背景。仅溢出时增加键盘停靠点，聚焦后用方向键、Home 和 End 浏览。自身有键盘导航的复合控件可以省略 `label`。用字符串 `resetKey` 区分不同结果集，改变它只重置垂直滚动位置。初次挂载时读取最近的 `dir`，运行时切换方向时传入 `dir="rtl"` 或 `dir="ltr"`。自定义 `viewport` 或 `content` 元素须转发属性和 ref。

此组件用于局部列表、代码片段和选项区。正文和占据主要视野的大面积面板遵循[滚动条分级规则](DESIGN.md#排版与布局)。

## 操作菜单

用 `ActionMenu` 在同套 `Button` 上打开操作列表。把按钮元素传给 `trigger`，提供菜单的 `label`、`items` 和 `onAction(id)`。需要控制开关时传 `isOpen` 和 `onOpenChange`。只选一个表单值请用下拉选择。

`ContextMenu` 包住操作对象，复用同一组动作。右键在指针旁打开，聚焦对象后按 Shift + F10、菜单键或 Enter 也可打开。保留可见的“更多”入口，触屏用户无需长按。上下键移动，Enter 执行，Escape 关闭并回焦。

- `items` 为空时，按钮保留焦点但不打开菜单，右键沿用浏览器行为。打开后清空列表会关闭菜单并交还焦点。受控时请在 `onOpenChange(false)` 中同步关闭，否则 `isOpen` 仍为真时补回列表会再次展开。若要展示暂不可用的命令，可保留该项并设 `isDisabled`。
- `ActionItem` 的 `id` 唯一且稳定，`label` 直接说明动作。可选 `icon`、`isDisabled`、`destructive`。删除等操作的确认与失败处理由宿主负责。
- 展厅「操作菜单」可在照片与更多按钮间交替收藏、置顶。代码入口演示两个触发方式共享回调。

## 数据表格

有明确列、排序与跨行选择时用 `DataTable`。搜索与详情组成的列表页仍用 `DataListPage`。表格需要 `label`、`rows`、`columns` 和返回稳定字符串的 `getRowKey`，不能把排序后的行号当作标识。

- 让 `render` 和 `compare` 保持纯函数。大表中可复用未变的 `rows` 与 `columns`，这样切换勾选时可跳过单元格生成和排序。数据或列配置更新时传入相应的新数组。
- 每个 `DataColumn<Row>` 提供 `id`、`label`、`render(row)`，用 `align` 统一表头和内容对齐。名称和编号默认 `start`。计量列可设 `isQuantity: true`，默认靠 `end` 对齐，若有 `compare` 则首次降序。组件不会解析单元格文字来判断类型。短状态或图标可用 `center`。
- 每列可选 `maxWidth`，同时限制表头与值的内容行宽，数字按 CSS 像素计算，也可用 `'18em'` 等 CSS 长度。例如张数列设置 `isQuantity: true, maxWidth: '10ch'`。单元格内边距另计，表格仍可分配额外空间。长文本自动换行，给排序按钮、单位和自定义控件留足最小宽度。
- 提供 `compare(a,b)` 才能点表头按升降序排序。只有当前排序列显示箭头。组件只排序传入的行，不修改原数组。普通列默认升序。显式的 `align` 和 `defaultSortDirection` 分别覆盖该列默认对齐和起始方向。切入该列时采用此方向，再次点击反转。
- 表格用 `defaultSort={{ column: 'size' }}` 指定初始列，沿用该列方向。显式传入 `direction` 只覆盖初始方向。初始列稍后才可排序时，届时确定方向。后续追加行或更新列保留用户的排序和勾选。省略 `defaultSort` 保持原顺序。受控时传 `sort` 和 `onSortChange`，格式为 `{ column: 'size', direction: 'descending' }`，清空传 `null`。
- 传 `getRowLabel` 开启勾选，为每行提供可读名称。可选 `selectOnRowClick` 让普通单元格也能切换勾选，焦点停在该行复选框，Tab 可继续到下一控件。行内交互控件和拖选文字不触发勾选。用 `selectedKeys` 和 `onSelectionChange` 受控，或用 `defaultSelectedKeys` 初始化。部分勾选时表头显示空框，原生复选框保留 `indeterminate` 状态。表头全选仅改变当前传入且未被 `isRowDisabled` 禁用的行，保留其他页的选择。删除记录后由宿主移除失效键。无数据时用 `emptyContent` 定制提示。
- 展厅「数据表格」初始按影集名称升序，切到张数时先降序。窄窗口只允许表格内部横向滚动。

## 日历与日期选择

`Calendar` 用于常驻月历，`DatePicker` 可直接键入或弹出同一月历。两者共用 `label`、`value` 与 `onChange`，或用 `defaultValue` 初始化。传有效的公历日期字符串 `YYYY-MM-DD`，清空用 `null`。无需转为 UTC 时间戳。`locale` 默认 `zh-CN`。可用日期为 `0001-01-01` 至 `9999-12-31`。界面按地区习惯显示年月日。当地历法无法表示指定日期或上下限时，保留语言和数字格式，改用公历显示。

- `minValue`、`maxValue` 包含边界。`isDateUnavailable(date)` 可排除休息日。两者都支持 `isDisabled` 和 `isReadOnly`。
- 表单用 `DatePicker` 的 `name`、`isRequired`、`description`、`error`，需要受控弹层时传 `isOpen` 与 `onOpenChange`。点击年月日分段直接编辑，点击框内斜杠、留白或日历图标可展开。方向键移动或调整日期分段，月历中 Enter 选取、Escape 关闭。
- 日期框打开时改为 `isDisabled` 会收起日历，保留日期并通知一次 `onOpenChange(false)`。重新启用后，非受控弹层保持关闭，受控弹层跟随最新的 `isOpen`。
- 悬停在年、月、日分段上滚动，上滚递增，下滚递减。悬停在月历标题上滚动，上滚看上月，下滚看下月。点击标题可按年浏览各月，用方向键移动、Enter 确认月份，Esc 返回。选择月份只定位日历，点选具体日期才更新字段。
- 展厅「日历与日期选择」展开预览后可双向核对常驻月历和日期字段。外部 `value` 改到另一天时，月历和键盘落点一起跟进。仅重新渲染或清空日期时，保留手动浏览的位置。玻璃版导出及相应类型使用 `Glass` 前缀。

## 分页导航

在展厅搜索「分页」「面包屑」或「快捷键」，打开「分页导航」试用。点「影集」返回上层，在五张的「山野」和两张的「海岸」之间切换。点右侧当前数字原位输入页码，按 Enter 或手机键盘的前往键跳转，按 Esc 或移开焦点取消。输入和滚轮翻页由展厅示例提供。两套风格分别从对应的组件与样式入口加载，下列属性通用。

- `Breadcrumb` 的 `ancestors` 从根到近列出上级。每项传 `label` 和真实 `href`，仅在应用内切换时改传 `onPress`。当前层用 `current` 独立标记，不重复放入上级。
- `Pagination` 是受控导航。`page` 从 1 开始，`pageCount` 为总页数。最多显示三个连续页码及前后按钮，零页或单页隐藏。当前页超界时仅修正显示，宿主负责同步数据、筛选重置和请求。用 `onPageChange` 更新本地状态，或传 `hrefForPage` 生成可复制、可新开标签的链接，两者选一。
- `Kbd` 使用原生键名标记，仅提示已有按键。多个键分开标注，保留读屏可理解的文字。分页与路径均可传 `aria-label` 区分同页多个导航区。

```jsx
<Breadcrumb ancestors={[{ label: '项目', href: '/projects' }]} current="文件" />
<Pagination page={page} pageCount={totalPages} onPageChange={setPage} />
<p role="status">第 {page} 页</p>
<GlassPagination page={page} pageCount={totalPages} hrefForPage={n => '/files?page=' + n} />
<GlassKbd>Enter</GlassKbd>
```

以上两组片段分别放在 `Theme` 和 `GlassTheme` 内。完整的本地列表示例见 [PagedList](registry/paged-list.tsx)。安装包内的 `registry/items/ethen-ui-paged-list.json` 包含同一份源码。按宿主路由设置路径，服务端已分页时不要再次切片。

## 两种聚焦搜索

页内搜索接收 `value`、按导航顺序排列的 `matches` 和 `onValueChange(text, selected?)`。每项提供唯一的 `id` 与可读的 `title`，可加 `name`。调用方负责筛选。有单独的结果区域时，将包含列表及空状态的稳定容器传给 `resultsRef`。把搜索框、附属建议与结果排列在同一片连续区域，组件会取三者的外接圆角矩形并留出羽化空间。将无关的页首示例放在这一区域以外。按 Esc 收起建议并保留查询和输入焦点。

全局搜索接收 `items` 和 `onSelect(item)`，可用 `description`、`keywords`、`icon` 扩充结果，用 `match(item, query)` 自定义匹配。点按钮或在非编辑状态按 Ctrl/⌘ + K 或 / 打开，方向键选择，回车确认。每页保留一个快捷键入口，额外实例传 `shortcuts={false}`。展厅在主界面打开全局搜索，选择后可在组件详情中直接试用。搜索栏按实际排版行数在胶囊形和多行圆角矩形之间过渡，支持软换行。结果可使用 `icon` 传入类别图标。按 Esc 或点击、轻点面板周围的背景即可关闭。退出时焦点留在窗口内，关闭后归还焦点并执行选中回调。退场中再按 Ctrl/⌘ + K 可继续当前查询。


## 骨架加载

默认入口的 `Skeleton` 沿用 HeroUI v3 的 `animationType`。玻璃入口提供 `GlassSkeleton`，可用 `style` 或 `className` 指定尺寸，`animationType="none"` 可显式停用扫光。

按最终内容的网格、圆角和尺寸立即预留空间。加载较久时再显示占位，展厅用 180ms；实际内容或错误一到就切换。用外层 `aria-busy` 表达加载状态，默认占位加 `aria-hidden="true"`，玻璃占位自带此属性。骨架中只放装饰形状。应用或系统减少动效时保留静态占位。

## 默认风格组件库

`FieldGroup` 将相关控件放入带可见组名的原生 fieldset。`legend` 提供组名，`disabled` 统一禁用参与原生表单提交的字段。description 和 error 与已有描述合并，orientation 可切换横排。`SelectField` 保留 HeroUI 的列表键盘导航，弹出列表按触发器起始边对齐，并随可用视口翻转。

`DialogPanel` 提供 `open/onOpenChange/title`、可选 `description/actions/closeLabel`。默认使用 HeroUI Modal，`variant="sheet"` 使用右侧 Drawer，正文可滚动。交互触发按钮应在关闭动画结束后仍然挂载。


从 `@ethengod/ui` 导入，入口导入一次 `@ethengod/ui/styles.css`，用 Theme 包住应用。

### Theme

`mode="system|light|dark"`，`density="comfortable|compact"`，`accent="blue|indigo|teal|rose"`，`motion="system|reduced"`。默认 dark 明暗、comfortable 密度、blue 强调色。切换主题不重挂载子项。嵌套主题独立，React Aria 浮层继承最近主题。

### 常用组合

| 名称 | 接口与使用场景 |
| --- | --- |
| Field | `label`、`description?`、`error?`、`value/onValueChange` 或 `defaultValue`。接收 name、type、isRequired、isDisabled 等 TextField 属性；ref 指向输入框。 |
| ToggleField | `label`、`description?`、`isSelected/onChange` 或 `defaultSelected`、`name`、`isDisabled`。可见文案与开关一起提供。 |
| SelectField | `label`、`items=[{id,label,description?,isDisabled?}]`、`value/onValueChange`、`description?`、`error?`、`name`。单选值为 string 或 null。 |
| SearchInput | `value/onValueChange`、`label?`、`placeholder?`，提供可访问名称和清空操作。`inputProps` 可为原生输入设置自动完成偏好及 ARIA 关系。 |
| Panel | `title?`、`description?`、`action?`、`children`、`headingLevel?`。相关内容的分组面板。 |
| SettingRow | `title`、`description?`、`children`。函数 children 接收 labelId / descriptionId，供控件关联文字。 |
| StatusBadge | `tone="neutral|info|success|warning|danger"` 与 children。短状态保留文字。 |
| Notice | `tone="info|success|warning|danger"`、`title?`、`children`、`action?`。错误为 alert，其余为 status。 |
| EmptyState | `title`、`description?`、`icon?`、`action?`。用于无内容或无结果。 |
| PageHeader | `eyebrow?`、`title`、`description?`、`actions?`。页面标题与主操作。 |

```tsx
<Field label="名称" name="name" value={name} onValueChange={setName} error={nameError} />
<ToggleField label="自动连接" name="autoConnect" isSelected={enabled} onChange={setEnabled} />
<SelectField label="分组" items={[{ id: 'work', label: '工作' }]}
  value={group} onValueChange={setGroup} />
```

### HeroUI 复合组件

以下名称保留 HeroUI v3 的实际 API：Accordion、Avatar、Button、ButtonGroup、Card、Checkbox、CheckboxGroup、Chip、ComboBox、Description、Drawer、FieldError、Form、Input、Label、ListBox、Modal、Popover、ProgressBar、Radio、RadioGroup、Select、Separator、Skeleton、Slider、Spinner、Switch、Tabs、TextArea、TextField、Tooltip。

相邻工具按钮可放在 `TooltipGroup` 中，每个 `TooltipGroup.Item` 接收文字 `label`、一个可聚焦的触发器和可选的 `placement`。首次悬停沿用延迟，键盘聚焦立即显示。同组近邻共用无箭头气泡。交互内容使用 Popover。强调色面板直接组合 Popover.Content 和 Popover.Dialog，由面板自身的边缘与触发位置表明归属。

Button 使用 `onPress`、`isDisabled`、`isPending`。复杂组合查看已安装版本的 `node_modules/@heroui/react/docs/components/`。普通字段优先使用上表的完整组合，避免漏掉标签和错误关联。

## 液态玻璃风格组件库

`GlassSelect` 的 `description`、`error` 及调用方的 `aria-describedby` 同时关联原生选择器，`ref` 指向 select。表单依然使用原生 name、required、disabled、multiple 与 size。`GlassDialog.portalContainer` 可显式指定同一 GlassTheme 内的稳定容器，适用于位于镜片或 transform 内的业务触发器。嵌套模态层应使用同一宿主。


从 `@ethengod/ui/glass` 导入，并在入口导入一次 `@ethengod/ui/glass.css`。这一套可独立使用，不要求默认 Theme 或 styles.css。

### GlassTheme 与材质

`GlassTheme` 接收 `mode="system|light|dark"`、`effects?: boolean`、`motion="system|reduced"`，以及 div 的属性。默认 dark 模式、启用效果、跟随系统动效偏好。它有自己的浮层容器。mode 不自动继承外层 Theme；需要联动时显式传入解析后的模式。减少动画会同时尊重系统、自身 motion 与外层 Theme 的要求。

`effects={false}` 关闭可选光学和指针运行时，保留静态 CSS 材质。`GlassSurface` 接收 div 属性，是玻璃内容容器。需要用户输入与具体动作时使用下面的控件，不手写内部 dk 结构。

### 控件

| 名称 | 接口与使用场景 |
| --- | --- |
| GlassButton | `variant="primary|outline|ghost"`，默认 outline；`size="default|small|icon"`；`onPress`、`isDisabled`、`pending`，以及 React Aria Button 属性。图标按钮必须提供可访问名称。 |
| GlassField | 原生 input 属性，加 `label`、`description?`、`error?`。使用 `onChange(event)`、`disabled`、`required`、`name`；错误与输入关联。 |
| GlassTextArea | 原生 textarea 属性与 `label`、`description`、`error`，默认三行，`ref` 指向 textarea。用 `onChange(event)` 读取 `event.currentTarget.value`。 |
| GlassCheckbox | 可见 `label`、`description`、`error`、`checked/defaultChecked`、`onCheckedChange(boolean)`。支持 `disabled`、`required`、`form`、`name`、`value` 和原生 input ref。半选传 `checked="mixed"`，不提交表单值，激活时请求 true。 |
| GlassTabs | `label`、`items=[{value,label,content,disabled?}]`，可传 `value/onValueChange` 或 `defaultValue`。每个 value 是唯一稳定的字符串。方向键跳过禁用项，`keyboardActivation="manual"` 用 Enter 或空格确认。默认卸载非活动内容，`keepMounted` 保留本地草稿，隐藏面板中的表单控件仍参与提交和校验。 |
| GlassPopover | `trigger` 传单个 `<GlassButton>`，`label` 给浮层命名。支持 `placement`、`open/defaultOpen/onOpenChange` 和内容 `className`。children 可为节点或 `({ close }) => …`，保存成功后调用 close。Escape 和点击外部可取消并回焦。 |
| GlassSelect | 原生 select 属性加 `label`；children 为 option。支持 `value/defaultValue`、`onChange(event)`、`disabled`、`name`。单选增强菜单与选择框独立，浏览器不支持时保留原生交互。 |
| GlassSwitch | `label` 为可访问名称。支持 `checked/defaultChecked`、`onCheckedChange(boolean)`、`disabled`、`pending`、`name`、`value`。设置 `id` 后可用 `<label htmlFor={id}>` 将可见文字与开关关联。 |
| GlassSlider | 受控 `value: number`、`onValueChange(number)`、`label`；可选 `min/max/step/unit/disabled/name/hideLabel`。当前值显示在轨道末端，无端点行。仅在图标或上下文已说明用途时使用 `hideLabel`，仍须传入可访问名称 `label`。保留原生范围输入的键盘与表单行为。 |
| GlassSegmented | `label`、`value`、`options=[{value,label,disabled?}]`、`onChange(value)`、`name?`。按钮组使用 radio 语义与方向键；选中层是单块连续玻璃。 |
| GlassDialog | `trigger?`、`title`、`description?`、`children?`、`actions?`，`variant="dialog|sheet"`。支持 `open/defaultOpen/onOpenChange`；`closeLabel` 普通弹窗默认“关闭”，重要确认默认“取消”。`closeButtonLabel` 为右上关闭按钮的可访问名称。`className` 加在材质面板上；`hideFooter` 隐藏内置页脚。trigger 是按钮内的文字/图标内容，不能再传一个 button；省略 trigger 时以 open/onOpenChange 接入外部触发器。 |
| GlassTooltipGroup | 包住相邻的 GlassTooltip，让同一片玻璃在按钮间移动并适应文字尺寸。离开时文字和镜片一同收起。 |
| GlassTooltip | `label`、`children`、`placement?`。children 提供一个可聚焦触发器，如 GlassButton。提示不能代替控件自身标签。 |

```tsx
<GlassField label="名称" name="name" value={name}
  onChange={event => setName(event.currentTarget.value)} error={nameError} />
<GlassSelect label="语言" value={language}
  onChange={event => setLanguage(event.currentTarget.value)}>
  <option value="zh">中文</option>
  <option value="en">English</option>
</GlassSelect>
<GlassDialog trigger="打开详情" title="项目详情" variant="sheet">
  <p>抽屉保留四边间距与圆角。</p>
</GlassDialog>
```

GlassDialog 传入 trigger 时自带触发按钮与关闭行为。省略 trigger 可作为外部触发的受控弹层，配合 open/onOpenChange；关闭后焦点由 React Aria 返回打开前的元素。`actions` 可加入业务操作，`hideFooter` 适用于已有独立操作区的内容。不要对 GlassTheme 或祖先施加会影响 fixed 浮层的 transform、filter 或裁剪。

`GlassSelection` 仍保留为底层能力。将它放进 `position: relative` 的按钮组，按钮以 `aria-selected` 或 `aria-checked` 标记选择。常规互斥选择优先用 GlassSegmented。每个选项都对应独立内容面板时用 GlassTabs。只读提示用 GlassTooltip，触发命令用 GlassActionMenu，放置表单或自由内容用 GlassPopover。

### 适用范围

可在 GlassTheme 或字段的祖先上设置 CSS 自定义属性 `--eu-glass-environment`，让字段的焦点光晕与所在背景配色协调。鼠标光只在启用动效的玻璃主题内跟随指针。按住玻璃控件时，局部光斑沿原材质扩散。

玻璃在有颜色、纹理或图形的背景上更易观察。曲面折射依赖 SVG backdrop-filter，增强下拉依赖 base-select；光学效果按目标浏览器回退。整个玻璃入口仍标记 experimental。精确来源与适配说明见 `src/glass/SOURCES.md`。

## 按需技术入口

技术入口不增加视觉分类。默认页面组合见 RECIPES.md。不要假设默认的完整页面组合已有一套同名 Glass 版本。

### 可调整分栏

方向键调整时分栏平滑过渡。直接拖动和首次定位即时跟随，减少动效时取消过渡。

从 `@ethengod/ui/layout` 导入 ResizablePanelGroup、ResizablePanel、ResizableHandle。面板和手柄按顺序直接放在分组中，可使用 Fragment。数字表示像素，字符串可用百分比、px、em、rem、vw、vh。拖动时只调整相邻面板，方向键调整 5 个百分点，Shift 微调 1 个百分点。Home 与 End 到边界，Esc 取消拖动。可折叠面板通过 Enter 收起或恢复。

```tsx
<ResizablePanelGroup orientation="horizontal">
  <ResizablePanel defaultSize="35%" minSize="20%">列表</ResizablePanel>
  <ResizableHandle withHandle aria-label="调整列表宽度" />
  <ResizablePanel minSize="30%">详情</ResizablePanel>
</ResizablePanelGroup>
```

尺寸比例使用百分比字符串，拖动和键盘由底层实现处理。

### 动效

从 `@ethengod/ui/motion` 导入。MotionProvider 统一偏好；Reveal 用于出现；StaggerList 用于短列表；AnimatedNumber 用于数值变化；ContentTransition 用于内容交接；BorderBeam 是可选装饰。

默认风格加载 `styles.css`，液态玻璃加载 `glass.css`。两份样式各自包含动效所需的规则。下面的片段放在 GlassTheme 内。用 `const [total, setTotal] = useState(23)` 保存数量，从 `@ethengod/ui/glass` 导入 GlassSurface 和 GlassButton。

```tsx
<GlassSurface style={{ padding: 16 }}>
  <p>已归档 <AnimatedNumber value={total} /> 张</p>
  <GlassButton onPress={() => setTotal(n => n + 8)}>归档下一批</GlassButton>
</GlassSurface>
```

动效组件会读取系统、Theme 和 GlassTheme 的减少动画偏好。要让整个区域静止，在所选主题上设置 `motion="reduced"`。只想让一组可选动效静止时，用 `<MotionProvider reducedMotion="always">` 包裹它们。源码和类型随包提供，来源见 `src/motion/SOURCES.md`。不要让控件与外层动效同时控制同一节点的 transform 或退出时机。
