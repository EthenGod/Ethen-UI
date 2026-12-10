# 未完成事项与验收条件

云端 Chromium 的当前结果与历史记录分开。版本证据见[验证索引](../../VALIDATION.md)；最新的可重放操作见[交接](../../HANDOFF.md#本地开发和交接复验)。不要把旧版候选复看列表逐轮搬进这里。

玻璃滑块、开关和滚动条在 Windows 目标图形配置、真实失焦与实体触屏仍需验证。重点对照同位置按住与起拖、折射色散、开关周边高光与主题光隔离，以及窗口未聚焦但仍消耗滚轮输入时的滚动条。Safari 等能力边界见 P01。

## P0 · 视觉和交接基准

### V01 · 当前两套展厅的视觉复核 — 开放

本轮按默认/玻璃各自复核全部公开组件。请直接比较对照册深色阅读窗的前后封面、深色音量轨道和浅色骨架。具体画面、修复和环境见[逐组件记录](../verification/public-components-2026-12-10.md)。

Ethen 已验收 `dcb049c` 的两套影集样板。后续展厅还可直接对照阅读首屏、24 张组件卡、深浅色和减少动效。

**验收条件：** 展厅使用真实组件与原有玻璃材质，动效和控件跟随所选风格。

位置：`src/theme.css`、`src/components/`、`src/glass/`、`preview/preview.css`、`preview/shell/`、`preview/gallery/`。

本项在 Ethen 复看当前展厅的导航、卡片、浮层和动效并确认后关闭。验收范围以当时打开的源码版本为准。[本机影集](http://127.0.0.1:4184/?sample#default)

### S01 · 源码版本对应

早期 GitHub 快照保留其远端父提交，原本机提交另有历史。交接页列出当时已回读的对应关系。核对新版本应比对提交与文件树，部署版本单独记录。[版本沿革](../../HANDOFF.md#版本沿革)

## P1 · 交互、消费与覆盖范围

### I01 · 浮层修复需要目标环境复验 — 本机 Chrome 已复验，视觉评审开放

早期 Chromium 记录覆盖默认遮罩回闪、玻璃壁纸、滚动锁和嵌套宿主 inert。Windows 接手分支对生产输出重新采样。对照明暗弹窗和抽屉、退出时遮罩与材质、窄窗快速重开和逐层焦点恢复。范围、结果和剩余环境见 [VALIDATION.md](../../VALIDATION.md)。

位置：`src/theme.css`、`src/glass/overlay-lifecycle.ts`、`src/glass/adapters.css`、`preview/shell/inspector-portals.tsx`、`preview/shell/glass-skin.tsx`、`preview/gallery/glass-collection.tsx`。

复验步骤：在有滚动内容的展厅分别打开默认 Modal、GlassDialog、Glass Sheet；测试关闭按钮、Esc、遮罩及退出中立即重开；再打开详情窗口中的内层弹窗，连续按两次 Esc。浅/深色、320/390px、系统/应用减少动画分别覆盖。

完成条件：材质在退出中持续，遮罩无回闪，页面宽度与滚动位置稳定；内层关闭后外层仍可操作，焦点逐层返回；无遗留滚动锁和不可点击区域。需记录真实目标浏览器/WebView，不能以 jsdom 模拟代替。

### I02 · 任意业务嵌套浮层没有通用验证 — 开放

`25a9526` 的独立安装项目在两种窗口/动效组合下，使用同一未变形的 portalContainer 打开内外归档弹窗，通过逐层 Esc 与回焦。第三方 Portal 和具体 WebView 宿主仍待对应项目复验。

GlassDialog 已提供 `portalContainer`。展厅的外层与内层对话框共用同一未变形的宿主，已检验逐层退出及焦点返回。其他业务的嵌套主题、第三方 Portal 和 WebView 仍开放。

位置：`src/glass/glass.tsx`、`preview/shell/inspector-portals.tsx`。

完成条件：在真实消费项目中验证预期嵌套布局和焦点；如果需要公共宿主 API，先定义并验证契约。不要通过删除 inert 或给宿主强加 top-layer 标记掩盖结构问题。

### I03 · 行内搜索移除高亮项后仍引用旧选项 — 开放

Linux Chromium 的实际安装包中，默认 FocusSearch 和 GlassFocusSearch 展开时，高亮 B 后由宿主删除 B，保留其他候选。此时没有选项处于选中态，输入框的 `aria-activedescendant` 仍指向已从 DOM 移除的 B。下一次方向键会建立有效引用。立即按 Enter 可关闭菜单，未提交已删除的记录。`73e67c0` 和 `ed12f80` 均复现。

验收条件是外部更新后，每个展开的搜索框都只引用当前存在的选项，或清除活动引用。复验两套风格的键盘导航与提交。[行内搜索](../../src/search/inline.tsx)

### C01 · 当前展厅没有完整展示包内动效与页面组合 — 开放

本轮完成全部 78 项公开能力的逐项审查，并补齐两套独立骨架入口至验收映射。41 个独立示例与 24 张展厅卡各有用途。是否增设展厅卡由具体业务使用决定。

展厅有 13 张默认卡和 11 张玻璃卡。独立 `/review/` 入口另行检查公开的动效、分栏、默认页面组合及其消费位置。常用组合是否纳入两套展厅，由实际项目需求决定。

完成条件：根据真实项目需要，把有价值的动效/组合纳入默认或玻璃所属类别，保留交互和代码示例；不增加用户未要求的第三类风格，不把现有 24 张组件卡当成全部公共能力覆盖。

### B01 · Windows Chrome 浏览器回归

`9be4a14` 的生产与离线展厅通过 47 项 Chrome 回归。运行 `npm run test:browser` 可重新生成 `artifacts/browser-check.json` 和同目录截图。历次结果和环境边界见[验证索引](../../VALIDATION.md)。

最终整理时在 `9be4a14` 复现了两个默认抽屉问题。矮窗滚动中关闭抽屉，4 次均丢失焦点。指针在抽屉捕获前移出边界，松开后再悬停，面板仍有 145px 偏移。候选修复在 Chrome 窄窗、矮窗、键盘和触控模拟中 72 次全部还焦，指针再次悬停时偏移回到 0。玻璃分块返回 404 时另测了 9 条恢复路径。运行 `npm run review:motion -- http://127.0.0.1:4184/ .` 可复查这些交互。GitHub 的 `Verify UI` 工作流在 PR 上运行工程与 Chromium 检查。检查结果与代码复审记录见 [PR #1](https://github.com/EthenGod/Ethen-UI/pull/1)。

### P01 · 浏览器、桌面 WebView 与 SSR 边界未覆盖 — 开放

本轮在 Linux Firefox 159 和 Playwright WPE WebKit 27.2 上各执行 18 项交互和 41 个独立入口，另用有窗口 Firefox 的系统菜单核对滚动、提交与 Esc。五入口 Node SSR、两个 Chromium hydration 场景通过。原生 Apple Safari、Windows 目标图形环境、Electron/Tauri、Next.js/RSC 和完整读屏矩阵仍开放。严格类型项目有一组上游 Motion/CSS 声明冲突，已验证替代锁文件组合。[逐项记录与版本](../verification/public-components-2026-12-10.md)

Windows Chrome 和 Edge 均已测试单文件 HTML 的本地 `file://` 入口。原生 Apple Safari、Electron/Tauri、Next.js SSR、完整屏幕阅读器和真实触屏矩阵仍待验证。玻璃的 SVG backdrop-filter、base-select、减少透明度/强制颜色有特定能力边界。

完成条件：先确定实际使用平台，再在该平台验证输入/选择、玻璃降级、浮层、键盘、明暗、减少动画和卸载。保留 glass 的 `experimental` 标记，直到有相应证据支持改变。

## P2 · 后续工程质量

| 编号 | 事项与依据 | 完成条件 |
| --- | --- | --- |
| E01 | 展厅主 JS 超过 500kB 构建提示；当前汇集大量演示 | 在视觉结构确定后记录真实加载/交互成本，再按场景拆分；不要破坏独立消费边界 |
| E02 | 已有工程检查和本机前后对照，整站视觉基准待定 | 依据 Ethen 对当前展厅的复核结果选择需要长期对照的画面 |
| E04 | 源码工具链与成品包的 Node 引擎要求不同。Windows 与 GitHub Actions 已在 Node 24 系列运行 | 如需支持其他开发环境，在声明范围的目标版本实测完整工具链。[开发环境](../../README.md#开发与验证) |

下载版本问题 E03 已用隔离升版复验。将测试副本改为 `9.8.7-review.4`，构建后同时保留一个旧名文件。默认与玻璃展厅都从 HTTP 和离线文件打开「接入项目」，四次显示的版本和安装命令均与实际下载匹配，下载字节均与该版 npm tar 包相同。可从 `npm run review:journey` 复验当前版本。

## 2026-11-30 交接时关闭的工程项

| 项目 | 处理 | 仍需注意 |
| --- | --- | --- |
| 交接入口误导为 GitHub 最新 | 重写 HANDOFF，记录三个版本来源 | 原本地历史与审查快照分别标记 |
| GlassButton 目录禁止 isPending，与代码冲突 | 改为 pending 首选、isPending 兼容；重新生成目录 | 不把两套其他属性当作通用同名接口 |
| 顶层 styles 易误读为所有风格必需 | 保留兼容字段并注明仅默认入口；按 libraries[].styles 选样式 | glass 独立消费只需 glass.css |
| 24 段示例检查没有可运行脚本 | 增加 check:examples 并接入 verify | 类型通过不能证明视觉或运行时完全一致 |
| 旧工作台/多分类演示留在活动源码 | 移除 5 个无引用旧预览文件，历史可恢复 | src/motion、src/layout、src/recipes 保留 |
| 测试脚本玻璃表面 locator 匹配两层 | 限定实际 `.eu-lg-stage` 内镜片 | 当次只做语法检查，后来执行结果见 B01 |
| 历史报告没有绑定源码 | 添加基线 SHA 与历史标签，本次结果分开保存 | 旧原始浏览器临时产物不可从源码包重放 |
