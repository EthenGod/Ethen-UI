# 未完成事项与验收条件

当前复核从展厅真实控件开始，另用独立夹具覆盖按需导出。浏览器、触控和视觉确认的范围见 [v14 复查](../verification/gallery-v14.md)。

当前展厅的候选来自它自己的组件目录。V01 保留到 Ethen 对照复看场景光、整卡拖动与搜索动效。[本轮复验](../verification/gallery-v15.md)

独立聚焦搜索组件待取得可复用原件。已核对云端交接源码与归档示例。继续迁移需要输入组件的 HTML 或 TSX、展开和收起样式，以及键盘和回焦处理。样例结果可以使用占位数据。[本轮已验范围](../verification/gallery-v13.md)

V01 继续等待 Ethen 复看标题留白、玻璃焦点和关闭键。[v11 到 v12 的四处对照](../verification/gallery-v12.md)

两批反馈的工程与视觉对照见[两套展厅复验](../verification/gallery-v11.md)。V01 等 Ethen 复看当前版本。

玻璃表单聚焦、抽屉操作区和滑块圆端已与 v9 对照。V01 继续留给 Ethen 复看。[三处组件的复验记录](../verification/gallery-v10.md)

v9 在云端复现了 v8 的混合输入菜单尺寸。Ethen 的设备配置仍未知，视觉确认保留在 V01。玻璃顶栏和滚动条的实测范围见[三处反馈复验](../verification/gallery-v9.md)。

v8 的四处批注及追加的反馈状态已做云端同条件对照。V01 保留到 Ethen 查看实际成品，实体设备和读屏范围见[本次验收](../verification/gallery-v8.md)。

私有展厅 v6 的八条反馈和随附动效走查见[本轮记录](../verification/gallery-v7.md)。原生菜单的系统外观、实体触屏、软键盘和非 Chromium 的折射效果仍需相应设备验证，V01 保留到 Ethen 目视复核。

私有展厅 v5 的九条批注已登记对应控件和可重放状态。玻璃折射强度保留给 Ethen 在实际显示器上复核，实体触屏、Safari 与读屏软件的表现仍待目标设备确认。[逐项复核](../verification/gallery-annotations.md)

`9be4a14` 的本机检查覆盖两套展厅、阅读与影集样板、37 个独立示例，并从离线文件进入两套风格。下列问题区分已复现的操作、尚待目标设备验证的行为和待 Ethen 决定的外观。每轮结果绑定当时的源码提交。[验证索引](../../VALIDATION.md)

## 本地巡检复核

对照 `eabb77b` 和 `590aab1` 后修正了恢复筛选结果时的交互遮挡，以及玻璃长选单滚动后沿错误边缘退出。另复查了旧版也存在的清空搜索、键盘立即关闭与矮窗大字号布局。重跑 `npm run test:browser` 验证实际点击和回焦；`npm run review:motion` 采样中途折返和首帧命中。浏览器脚本只覆盖各自记录的场景，V01 保留到 Ethen 目视复核。[三版对照与复验记录](http://127.0.0.1:4184/vibe-review/)

`eabb77b` 的默认紧凑选择框会溢出长值，玻璃菜单上翻时绕中央缩放。分段选择靠两处底色交替显示，筛选折返时同屏卡片会跳过一列的大半距离。本轮分别复验了上下展开、选中与键盘焦点、窄窗和强制颜色、折返首帧及减少动效。可用 `test:browser` 和 `review:motion` 复验，V01 继续等 Ethen 目视确认。[本机比较](http://127.0.0.1:4184/control-refinements/)

从 `255d6e3` 的生产展厅复现了浮层中途关闭闪回、减少动效后滑块丢失拖动、手风琴在换行后跳高，以及懒加载期间覆盖用户最新选择。修后保留基线与新版录屏，V01 仍待 Ethen 查看实物。[动效走查](../verification/gallery-motion.md)

`7a90699` 的实物复看发现默认禁用标签重复淡化、浅色提示图标偏淡、两套浮层关闭按钮与标题错位，以及玻璃表单标签难以区别于说明。修后已复测可复用组件及展厅，V01 仍等 Ethen 比较实物。[组件状态复核与同尺寸截图](../verification/component-polish.md)

`6b78e35` 的 15px 白边已定位到视口滚动条和抽屉锁定后的文档底色。修复后实拖原生滑块，复核了三个背景的表单文字，并逐张检查最小用法的查看与复制。Firefox 本机实测待有可用安装。[320px 定点记录与前后图](../verification/scrollbar-review.md)

从 `29d5e2c` 的实物逐项检查字号、表单、玻璃示例明暗、样板首屏、长文本、侧栏、浮层和反馈。发现与复核数据见[本轮巡检](../verification/design-audit.md)。V01 保留开放状态，等 Ethen 查看两套本地预览。

## P0 · 视觉和交接基准

### V01 · 当前两套展厅的视觉复核 — 开放

Ethen 已验收 `dcb049c` 的两套影集样板。后续展厅还可直接对照阅读首屏、22 张组件卡、深浅色和减少动效。

**依据：用户反馈。** 用户要求基于真实组件、动效与原有玻璃实现，并使页面跟随所选风格。早期替换页面控件后，Ethen 仍反馈“效果还是太差”。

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

GlassDialog 已提供 `portalContainer`。展厅的外层与内层对话框共用同一未变形的宿主，已检验逐层退出及焦点返回。其他业务的嵌套主题、第三方 Portal 和 WebView 仍开放。

位置：`src/glass/glass.tsx`、`preview/shell/inspector-portals.tsx`。

完成条件：在真实消费项目中验证预期嵌套布局和焦点；如果需要公共宿主 API，先定义并验证契约。不要通过删除 inert 或给宿主强加 top-layer 标记掩盖结构问题。

### C01 · 当前展厅没有完整展示包内动效与页面组合 — 开放

展厅有 12 张默认卡和 10 张玻璃卡。独立 `/review/` 入口另行检查公开的动效、分栏、默认页面组合及其消费位置。常用组合是否纳入两套展厅，由实际项目需求决定。

完成条件：根据真实项目需要，把有价值的动效/组合纳入默认或玻璃所属类别，保留交互和代码示例；不增加用户未要求的第三类风格，不把现有 22 个条目当成全部公共能力覆盖。

### B01 · Windows Chrome 浏览器回归

`9be4a14` 的生产与离线展厅通过 47 项 Chrome 回归。运行 `npm run test:browser` 可重新生成 `artifacts/browser-check.json` 和同目录截图。历次结果和环境边界见[验证索引](../../VALIDATION.md)。

最终整理时在 `9be4a14` 复现了两个默认抽屉问题。矮窗滚动中关闭抽屉，4 次均丢失焦点。指针在抽屉捕获前移出边界，松开后再悬停，面板仍有 145px 偏移。候选修复在 Chrome 窄窗、矮窗、键盘和触控模拟中 72 次全部还焦，指针再次悬停时偏移回到 0。玻璃分块返回 404 时另测了 9 条恢复路径。运行 `npm run review:motion -- http://127.0.0.1:4184/ .` 可复查这些交互。GitHub 的 `Verify UI` 工作流在 PR 上运行工程与 Chromium 检查。检查结果与代码复审记录见 [PR #1](https://github.com/EthenGod/Ethen-UI/pull/1)。

### P01 · 浏览器、桌面 WebView 与 SSR 边界未覆盖 — 开放

Windows Chrome 和 Edge 均已测试单文件 HTML 的本地 `file://` 入口。Safari、Firefox、Electron/Tauri、Next.js SSR、完整屏幕阅读器和真实触屏矩阵仍待验证。玻璃的 SVG backdrop-filter、base-select、减少透明度/强制颜色有特定能力边界。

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
