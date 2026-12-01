# 未完成事项与验收条件

适用：2026-11-30 交接。用户已拒绝当前视觉效果。`available` 目录状态只表示导出存在，不表示设计验收。下列“未验证”不等于已复现故障，“历史通过”也不等于当前版本或所有浏览器无缺陷。

当前本地分支 `work/gallery-controls` 已将阅读排版加入两套展厅首屏，新增两个默认组合，并补齐玻璃下拉和浮层接口。本轮复查覆盖两套展厅的导航对齐、窄栏按钮、筛选计数、接入指南的留白与短窗滚动。视觉取舍仍待 Ethen 评审。[当前工程记录](../verification/reading-gallery.md)

## P0 · 视觉和交接基准

### V01 · 默认与玻璃效果未通过验收 — 开放

Windows 接手分支现有两页同题样板。编辑标题、切换画幅，检查表单正常/错误/禁用/等待状态，并查看实际弹窗和来源抽屉。切换风格、明暗和减少动态可直接对照。下一步由 Ethen 评审两页，再决定推广范围。

**依据：用户反馈。** 用户要求基于真实基础/动效组件和自己的原有玻璃实现，页面应与所选风格统一；最新再次反馈“效果还是太差”。此前整页换成对应控件仍未满足要求。

位置：`src/theme.css`、`src/components/`、`src/glass/`、`preview/preview.css`、`preview/shell/`、`preview/gallery/`。

下一步：对照真实参考，列出采用与改编差异，先做两套小规模样板。不要把现有银灰壁纸、卡片密度、字体比例或圆角认定为已批准规范。

完成条件：用户认可两套样板；导航、搜索、卡片、浮层、状态和动效有一致依据；再逐项推广。类型检查、单元测试与构建不能代替这项。

### S01 · GitHub 源码入口 — 私有工作分支已同步交付基线

**依据：本次读取远端。** GitHub main 为 `ccca3290…`，线上和整理前 Site 源码为 `5ad9538…`。最新实现不能从 GitHub main 直接获得。

私有工作分支 `work/gallery-takeover` 的 `c4176f6` 对应本地 `dcb049c`，后续的 `1b78a19` 对应含阅读排版与仓库整理的 `87d41ef`。两个快照均已从远端回读。本地 `work/gallery-controls` 保留完整开发历史，远端快照的提交说明标明本地源码版本。[交接记录](../../HANDOFF.md)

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

**依据：实际入口。** 只有默认 12、玻璃 10 个条目；`/motion`、`/layout`、`/recipes` 仍是公开能力，现有高级动效/页面组合没有完整纳入两类展厅。Glass 对应 recipes 尚不存在。

完成条件：根据真实项目需要，把有价值的动效/组合纳入默认或玻璃所属类别，保留交互和代码示例；不增加用户未要求的第三类风格，不把现有 22 个条目当成全部公共能力覆盖。

### B01 · Windows Chrome 浏览器回归 — 本机默认图形配置 34 项通过

已对 Windows Chrome 生产页面和离线文件执行展厅与新增样板回归。运行 `npm run test:browser` 可重新生成 `artifacts/browser-check.json` 和同目录截图。首次 22 项中的 5 个失败与修正依据见 [VALIDATION.md](../../VALIDATION.md)。

本机生产构建已完成这一项。强制软件渲染下的掉帧和未覆盖平台继续保留在验证记录中。

### P01 · 浏览器、桌面 WebView 与 SSR 边界未覆盖 — 开放

Windows Chrome 已测试单文件 HTML 的本地 `file://` 入口。Safari、Firefox、Electron/Tauri、Next.js SSR、完整屏幕阅读器和真实触屏矩阵仍待验证。玻璃的 SVG backdrop-filter、base-select、减少透明度/强制颜色有特定能力边界。

完成条件：先确定实际使用平台，再在该平台验证输入/选择、玻璃降级、浮层、键盘、明暗、减少动画和卸载。保留 glass 的 `experimental` 标记，直到有相应证据支持改变。

## P2 · 后续工程质量

| 编号 | 事项与依据 | 完成条件 |
| --- | --- | --- |
| E01 | 展厅主 JS 超过 500kB 构建提示；当前汇集大量演示 | 在视觉结构确定后记录真实加载/交互成本，再按场景拆分；不要破坏独立消费边界 |
| E02 | 没有 CI 与已接受的视觉基准 | 样板被认可后建立合适的自动回归与截图基准，不锁定被拒绝的设计 |
| E03 | `preview/main.tsx` 的下载文件名和显示版本写死为 0.1.0，下载构建脚本读取 package.json | 升级版本前统一来源，确保链接、页面文案、包版本一致 |
| E04 | Node 最低要求为 22.12.0，但本次只验证 Node 24.22.3 / npm 11.19.1 | 确认实际支持的工具链范围，再补最小版本验证 |

## 本次整理关闭的工程项

| 项目 | 处理 | 仍需注意 |
| --- | --- | --- |
| 交接入口误导为 GitHub 最新 | 重写 HANDOFF，记录三个版本来源 | GitHub 同步本身仍未完成 |
| GlassButton 目录禁止 isPending，与代码冲突 | 改为 pending 首选、isPending 兼容；重新生成目录 | 不把两套其他属性当作通用同名接口 |
| 顶层 styles 易误读为所有风格必需 | 保留兼容字段并注明仅默认入口；按 libraries[].styles 选样式 | glass 独立消费只需 glass.css |
| 24 段示例检查没有可运行脚本 | 增加 check:examples 并接入 verify | 类型通过不能证明视觉或运行时完全一致 |
| 旧工作台/多分类演示留在活动源码 | 移除 5 个无引用旧预览文件，历史可恢复 | src/motion、src/layout、src/recipes 保留 |
| 测试脚本玻璃表面 locator 匹配两层 | 限定实际 `.eu-lg-stage` 内镜片 | 只做语法检查，22 场景仍未执行 |
| 历史报告没有绑定源码 | 添加基线 SHA 与历史标签，本次结果分开保存 | 旧原始浏览器临时产物不可从源码包重放 |
