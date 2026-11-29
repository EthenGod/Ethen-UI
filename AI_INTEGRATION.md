# AI 接入 Ethen UI

## 先读什么

1. 目标项目的 AGENTS.md、依赖、锁文件和样式入口。
2. 本包的 catalog.json、DESIGN.md，以及任务对应的 COMPONENTS.md 或 RECIPES.md。
3. 仅当需要核对 HeroUI 原始属性时，读 `node_modules/@heroui/react/docs/llms.txt` 和对应组件文档。本包使用 HeroUI 3.2.8，避免套用 v2 示例。

## 默认选择

在已安装本包的项目里，用 `npx --no-install ethen-ui find 设置` 检索对应组件；详细目录在 `node_modules/@ethengod/ui/catalog.json`。这里的命令只读取随包文件。

- 默认视觉：indigo 强调色、comfortable 密度、system 明暗、system 动效偏好。
- 设置界面用 SettingsPage + Panel + Field / ToggleField / SelectField。
- 列表详情用 DataListPage + DetailDrawer。业务应用提供数据、检索文本、筛选值与选择回调。
- 框架用 AppShell。只有实际需要拖动分栏时再引入 layout 入口。
- 状态动画先用组件内置效果，结构动画才引入 motion 入口。
- 玻璃页面显式引入 glass 入口和 glass.css。不要把玻璃运行时导入普通基础入口。
- 同类控件使用目录的默认项。复用现有组件与组合，不重新写按钮、字段、弹层样式。
- 没有的能力应作为明确缺口处理；不能编造导出、属性或安装命令。

## 安装

当前使用私有 tar 包。若目标项目尚未安装，先按 README 在库中 `npm pack`，把产物放到目标项目的 `vendor/`，安装该文件并提交更新后的锁文件。不要执行 `npm install @ethengod/ui` 假设公共 npm 已发布。

包名导入组件。在入口导入一次 `@ethengod/ui/styles.css`。Theme 包住应用或试点区域。它通过 React Aria 的 PortalProvider 让浮层继承对应主题；容器祖先不应增加限制 fixed 浮层的 transform 或裁剪。

库的 CSS 已编译，不要求目标项目再加 Tailwind 构建插件。目标项目自身如使用 Tailwind，避免重复初始化或用上游初始化器覆盖已有主题文件。

## 保留业务行为

Field 的文本回调为 `onValueChange(string)`。SelectField 的单选值为 `string | null`，不是原生 change 事件。ToggleField 使用 `isSelected` 和 `onChange(boolean)`。

Button 原样沿用 HeroUI v3：`onPress`、`isDisabled`、`isPending`，并保留原生 `type="submit"`。原始 HeroUI 组件也保留其组合 API。不要套用旧 Desktop UI Kit 的 `pending`、`checked`、`onCheckedChange` 属性。

保留字段名、表单提交字段、校验、重置、数据请求与失败处理。SettingsPage 只管理页面结构和提交守卫，值和请求由调用方控制。DataListPage 的 renderItem 返回展示内容，行内独立按钮应放到明确的页面操作区域，以免嵌套交互。

## 动效

基础反馈 150 ms，进入 250 ms，退出 200 ms。一个节点的同一属性只由一个动画机制控制。

启用 motion 时包裹 MotionProvider；它同时尊重系统偏好与 Theme 的 reduced 设置。ContentTransition 的离场层不应继续接收焦点。连续装饰只在可见且允许动画时运行。

## 完成验证

运行目标项目的类型检查、测试和构建。在真实入口完成编辑、校验失败、保存失败、成功、重置和重复操作。检查 Tab、方向键、Esc、焦点返回、深浅色、窄窗和减少动态效果。

报告新增依赖、使用的版本、通过项和未测试环境。不得把 jsdom 测试当成真实 WebView 或 GPU 性能结果。

## 可直接使用的任务文本

> 用已安装的 Ethen UI 实现这页。先读目标项目规则与包内 catalog.json、AI_INTEGRATION.md。沿用项目预设，优先选择完整页面组合。连接现有数据、字段、校验与回调，补齐加载、空、错误、等待和成功状态。保持组件默认视觉与动效。验证真实安装、键盘、浮层、明暗和窄窗，报告实际结果。
