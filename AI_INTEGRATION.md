# AI 接入 Ethen UI

页内筛选选用 `FocusSearch` 或 `GlassFocusSearch`，传入调用方筛选后的候选。全局入口选用 `SpotlightSearch` 或 `GlassSpotlightSearch`，传入项目自己的索引和选择回调。[组件手册](COMPONENTS.md)

## 先选风格

本包只有两套视觉体系：`default`（默认风格）和 `glass`（液态玻璃风格）。已有项目沿用其选择；新项目未指定时使用 `default`。不要把动效、布局或页面组合当作第三套风格。

| 风格 | 组件入口 | 主题容器 | 样式 |
| --- | --- | --- | --- |
| default | `@ethengod/ui` | `Theme` | `@ethengod/ui/styles.css` |
| glass | `@ethengod/ui/glass` | `GlassTheme` | `@ethengod/ui/glass.css` |

`catalog.json` 顶层 `libraries` 定义这两套入口；条目的 `library` 表示归属。样式以所选 `libraries[].styles` 和条目 `styles` 为准；顶层 `requirements.styles` 是兼容保留的默认入口要求，不代表 glass 也需 styles.css。`category` 是技术类型，用于查找与维护。

## 阅读顺序

1. 目标项目的 AGENTS.md、依赖、锁文件和样式入口。
2. 本包的 catalog.json、DESIGN.md，以及任务对应的 COMPONENTS.md。
3. 默认页面组合再读 RECIPES.md。需要核对 HeroUI 属性时，读已安装版本的 `node_modules/@heroui/react/docs/llms.txt` 和对应组件文档。本包固定 HeroUI 3.2.8，不使用 v2 API。

在已安装项目中执行 `npx --no-install ethen-ui find Glass` 或 `npx --no-install ethen-ui find 设置 --json`。命令只读取随包目录。

## 安装与主题

当前使用私有 tar 包。目标项目未安装时，按 README 在库中执行 `npm pack`，将产物放入目标项目的 `vendor/` 后安装实际文件，提交更新后的锁文件。不能假设公共 npm 已发布。

通过包名导入，样式在入口导入一次。库 CSS 已编译，不要求消费者添加 Tailwind 构建插件。已有 Tailwind 项目不重复初始化主题。

默认风格用 `Theme` 包住应用：默认 `accent="blue"`、`density="comfortable"`、`mode="system"`、`motion="system"`。indigo、teal、rose 仍可用。

玻璃风格用 `GlassTheme` 包住区域或应用，调用 Glass 前缀控件。GlassTheme 自带浮层容器，可独立使用。不要把 HeroUI 复合节点改成 dk 类来模拟玻璃控件。`dk-*` 为继承的内部材质契约，不供业务选择器依赖。

Theme / GlassTheme 的祖先不能通过 transform、filter 或裁剪改变固定浮层的包含块。弹窗与抽屉需继承触发区域的主题。

## 控件选择

默认表单可用 FieldGroup 提供可访问组名，受控对话框或抽屉优先用 DialogPanel；需要定制结构时仍可直接组合 HeroUI。玻璃下拉通过 GlassSelect 的 description/error 提供帮助与错误。嵌套 GlassDialog 时可把同一稳定宿主传给两层的 portalContainer。


- 默认风格：普通字段优先 Field / ToggleField / SelectField；复杂结构使用 HeroUI v3 复合 API。完整设置页可用 SettingsPage + Panel；列表详情可用 DataListPage + DetailDrawer。
- 玻璃风格：使用 GlassButton / GlassField / GlassSelect / GlassSwitch / GlassSlider / GlassSegmented。弹窗用 GlassDialog，抽屉设 `variant="sheet"`，辅助提示用 GlassTooltip，内容容器用 GlassSurface。
- 状态反馈先用控件内置效果。只有结构过渡才引入 `/motion`，确实需要分栏才引入 `/layout`。这些入口是技术能力，不改变所选风格。
- 没有的能力应报告为明确缺口；不能编造导出、属性、完整页面组合或安装命令。

## 接口不能混用

| 意图 | 默认风格 | 液态玻璃风格 |
| --- | --- | --- |
| 按钮等待 | `Button isPending` | `GlassButton pending` |
| 按钮禁用 | `Button isDisabled` | `GlassButton isDisabled` |
| 单行输入 | `Field onValueChange(string)` | `GlassField onChange(event)` |
| 单选字段 | `SelectField items + onValueChange(string \| null)` | `GlassSelect` 内写 `option`，`onChange(event)` |
| 开关 | `ToggleField isSelected + onChange(boolean)` | `GlassSwitch checked + onCheckedChange(boolean)` |
| 字段禁用 | `Field isDisabled` | `GlassField disabled` |

GlassButton 首选 `pending`，兼容 React Aria 的 `isPending`；两者任一为 true 时进入等待状态。两套按钮均保留 `type="submit"` 与 `onPress`。以类型声明为准，不从其他库推测参数。

保留字段名、表单提交、校验、重置、请求与失败处理。保存失败保留输入。SettingsPage 管理页面结构与提交守卫，值和请求由调用方控制。DataListPage 的 renderItem 内不嵌套独立按钮或输入。

## 玻璃与动效边界

玻璃控件继承原库的材质结构、单块移动选中层、滑块拇指与浮层外观；不能只加半透明背景就视为接入完成。抽屉四边留空、四角圆角。支持增强选择器的浏览器中，下拉菜单独立交互。

光学增强取决于目标浏览器。`effects={false}` 关闭可选运行时，保留静态材质。系统或应用减少动画时保留可读结果，取消非必要形变和循环。隐藏、离屏与卸载时回收可选运行时。

自有玻璃反馈约 150ms，进入 250ms，退出 200ms。默认组件保留 HeroUI 各组件原生的动效与卸载协议，不能把统一时长单独覆盖到其中一层；Modal 的遮罩与面板退出应保持上游配对时序。一个节点的同一属性只由一个机制控制。启用 `/motion` 时使用 MotionProvider，尊重系统与 Theme 的减少动画设置。

## 完成验证

运行目标项目类型检查、测试与构建，再检查真实安装与浏览器行为。核对输入、校验、保存成功/失败、重置、禁用与重复操作；检查 Tab、方向键、Esc、焦点返回、深浅色、窄窗与减少动画。

玻璃还要检查弹层位置、菜单与选择框独立移动、过渡期间材质、`effects={false}` 和卸载清理。不能把 jsdom 测试当成真实 WebView 或 GPU 性能结果。

报告实际通过项和未测试环境，不将旧版验证记录套用到新界面。

## 可直接使用的任务文本

> 用已安装的 Ethen UI 实现这页。先读项目规则与包内 catalog.json、AI_INTEGRATION.md，沿用项目选定的 default 或 glass 风格。使用对应组件、主题和样式，不混用两套状态属性。连接现有字段、校验、数据与回调，保留加载、空、错误、等待和成功状态。验证真实安装、键盘、浮层、明暗、窄窗与减少动态效果，报告实际结果。
