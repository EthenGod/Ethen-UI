# Ethen UI 项目交接

## 独立核心包

[核心包](docs/CORE.md)覆盖控件、图标、动效与分栏。完整包保留原有主题和其他组件依赖。两套示例在本地 review 的 foundations 与 glass-foundations，复验入口见[维护约定](docs/MAINTENANCE.md#核心包与完整包)。

## 当前入口

先用 `git status --short --branch` 和 `git rev-parse HEAD` 核对分支与提交。工作分支提交、预览和两处正式展厅分别登记。

- [两套组件的性能与回归](docs/verification/components-2026-12-27.md)以合并前主线 `92dc3e7` 和私有展厅 v61 工作分支 `aadbd5e` 分别对照。后者已有 [集合组件优化](docs/verification/collections-2026-12-26.md)、[新增控件](docs/verification/essential-controls-2026-12-26.md)、[联合验收](docs/verification/joint-2026-12-26.md)和[通知与输入修订](VALIDATION.md#多行输入复选与通知)。无需再次合并这些祖先分支。
- 先从两套展厅检查照片说明和通知。再复核菜单焦点及图标更新、跨页勾选、千行表排序中途换向、日历关开和搜索结果回焦。完整操作见[开放问题](docs/handoff/ISSUES.md)。
- 在展厅 `#default` 与 `#glass` 搜索「操作菜单」「数据表格」「日历与日期选择」。[组件手册](COMPONENTS.md#操作菜单)列出值格式和受控边界，[复验清单](docs/MAINTENANCE.md#操作菜单数据表格与日历)按交互归类，[验证索引](VALIDATION.md)记录实测版本与环境。
- [私有展厅](https://ethen-ui-gallery.ethengod.chatgpt.site/)与 [GitHub Pages](https://ethengod.github.io/Ethen-UI/) 均与主线合并独立。
- [仓库](https://github.com/EthenGod/Ethen-UI)：先核对 `git rev-parse HEAD`。不要把工作分支、主分支和在线展厅当成同一版本。
- [项目地图](PROJECT_MAP.md)、[维护约定](docs/MAINTENANCE.md)、[开放问题](docs/handoff/ISSUES.md)：分别查位置、长期契约和未验证边界。
- [接入指南](AI_INTEGRATION.md)、[组件目录](catalog.json)、[组件手册](COMPONENTS.md)：接入者使用实际安装版，并在目标项目记录所选风格、范围、环境与验收要求。

## 表单、确认与反馈

两套展厅可搜索「多行输入」「重要确认」「滚动区域」，检查表单提交、归档后撤销和键盘滚动。玻璃展厅另测「标签页」「交互浮层」。运行 `npm run check:consumer -- --browser` 检查真实安装后的两套独立样式、弹窗通知播报节点、焦点与双轴滚动。见[组件手册](COMPONENTS.md#确认与通知)和[分支复验](docs/verification/essential-controls-2026-12-26.md)。

1. 照片说明输入 91 个 a，触底后从滑块边缘回拖，再试调整角滚轮。改成前短后长的两段内容，核对短句移动、长段淡化、正文回中、选区、滚动位置和四位计数收尾。
2. 在「确认与通知」中连续切换收藏，试短拖、快甩、回拉和松手后立即接住。上下拖动短列表和长列表到两端，检查回弹、后排标题、顶栏和侧边阴影。在亮色背景上悬停并按住深色玻璃通知的「撤销」，检查光照下的文字。展开后用键盘访问后排，切换横竖屏和减动效，再打开记录。
3. 玻璃模式连续用方向键切换文件列表，核对开关、文件行的留白与明暗背景上的材质。在「最近影集」检查边缘渐隐和末端滑块。

## 本地开发和交接复验

用源码工具链支持的 Node 版本。开发与成品包的要求不同，见 [README](README.md#开发与验证)。

```sh
npm ci
npm run verify
npm run review:build
npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort
```

`dist/` 是组件库，`out/` 是展厅；`out/Ethen-UI-Preview.html` 可离线打开。运行后的 `/review/` 是独立示例。截图、录像和生产输出不提交到 Git。

首次运行浏览器检查，执行 `npm exec -- playwright install chromium`，或用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定可用的 Chromium。另开终端执行 `npm run test:browser`；按需执行 `npm run review:motion -- http://127.0.0.1:4184/ .`。从两套展厅真实控件复验，不用录屏或 jsdom 结果代替。

1. 默认与玻璃各查明暗、键盘，以及系统和应用的减少动效。按住拖动玻璃标题岛的标志和风格切换，检查横纵拉伸和松手回弹时文字、控件、选中层与背景无相对漂移。
2. 玻璃音量卡检查空轨按下、立刻起拖、按住停顿、垂直小幅拉动和快速折返。镜片、光条和数值不跳变。
3. 无线开关检查双向拖动、轨道渐变、松手立即重抓及鼠标接近时的高光。镜片排除主题光，普通背景仍透过。
4. 一级滚动条默认浮层，正文不重新居中。显式留位时只调整正文宽度。比较指针离开、未聚焦时滚轮滚动、点击轨道；内层横竖滚动条另查点击和长度变化。
5. 两套「接入项目」分别检查实际下载、安装包版本与复制指令。复查 HTTP 和离线入口。

导航与重排的复验入口是两套展厅的「分页导航」「阅读排版」「接入项目」，以及默认套的「折叠面板」。先检查键盘和滚轮，再连续收窄、放宽及反向拖动窗口。检查文字让位、焦点随卡片保留及减少动效，详见[维护约定](docs/MAINTENANCE.md)。

新增条目按[维护约定](docs/MAINTENANCE.md#新增展厅条目)登记。默认展厅按示例数组顺序展示，玻璃手势表仍需逐项登记。

从 `3745042` 继续的稳定布局与混合输入检查见[设计规范](DESIGN.md#设置条目的留白)和[输入切换回归](docs/MAINTENANCE.md#指针能力和输入切换)。复验默认「开关与复选」请固定 1234 × 1261、深色，在同一页切换鼠标与触控。五行各 44px，加分隔区共 237px。设备适配仅供宿主显式启用。两套内联搜索建议在适配容器内也保持至少 44px 行高，复验脚本见 `scripts/check-device-layout.mjs`。

两套展厅和交互样板的一级滚动条默认浮层，使用 `?rail=reserve` 对照留位。运行 `npm run test:browser` 中的 `document-rail-controls-and-gutter` 和 `gallery-detail-motion-and-sheet-slider` 复核显隐、留位与切页。

两套界面统一字体角色，接入应用需[从官方单独准备 MiSans](README.md#在接入项目内置字体)。仓库与安装包只带三款 OFL 字体。普通 CI 走 Noto 回退，[字体专项](docs/MAINTENANCE.md#字体与截图复核)需私有原件。线上展厅独立更新。

独立图标复验以 `7684d43b` 为对照。运行 `npm run review:icons` 查看 [图标与动效](docs/verification/details-2026-12-14.md#独立图标预览)，产物只用于单独复核。

两套主题未传 mode 时默认深色；跟随系统需明确传入 mode="system"。修改展厅默认明暗时，同步入口 HTML 的首帧和查询参数读写，复验浅色系统下的首开和手动切换后进入影集。

组件更新时，请从[验证索引](VALIDATION.md)核对对应提交和测量范围。更新展厅时，从干净提交运行 `npm run verify` 和 `npm run stage:gallery`，仅使用命令最后输出的静态目录。两站共用该目录，部署提交与源码提交分别登记。[发布文件边界](docs/MAINTENANCE.md#展厅交付)

范围和环境边界见[验证索引](VALIDATION.md)。早期已绑定版本的报告仍在 [docs/verification](docs/verification/)；旧交接内容用 Git 历史追溯，不把历次候选当成当前待办。

## 版本沿革

- #30 合入[组件检索](VALIDATION.md#组件检索)和[增量更新与计量列](VALIDATION.md#增量更新与计量列)。较早的七项展厅操作以 v39 对照，见[第三轮验收](docs/verification/collections-2026-12-21.md#分支验收)。
- `be68f504` 之后的图标、滚动条、控件动效与玻璃滑块见[细节验收](docs/verification/details-2026-12-14.md)。抽屉、搜索、页签、折叠区和文字选择复核于 `280d437a`。
- #23 合入[设计、动效与交互修正](docs/verification/design-motion-2026-12-12.md)，#24 将两套风格首次打开改为深色。当时对照提交为 `511b803b`。
- #21 后以 `73e67c0` 开始的[公共组件审查](docs/verification/public-components-2026-12-10.md)以 `bcea826` 对照 78 项导出。#22 保留 `25a9526` 的行内搜索优化，`b96b50b` 恢复 DataListPage 对新数组复用已更新行对象的支持。

2026-11-30 的交接基线：当时线上展厅 v3 对应 `5ad9538`，私有 GitHub 的 `main` 为早期迁移版 `ccca329`。Windows 接手时以恢复的本地源码 `9f005ef` 开始。早期工作台、分类动效与页面组合的展示文件可在原源码历史 `5ad9538` 的 `preview/demo-sections.tsx`、`preview/gallery/effects.*` 和 `preview/gallery/recipes.*` 找到。

历史 GitHub 审查快照 `c4176f6`、`1b78a19` 和 `02c8b44` 分别对应本地 `dcb049c`、`87d41ef`、`29d5e2c`。审查快照与原本地历史的提交号不同。交接时用 `git rev-parse HEAD` 核对正在运行的源码，远端分支及合并状态以仓库和 PR 记录为准。线上部署单独核对。[EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI) · [PR 记录](https://github.com/EthenGod/Ethen-UI/pulls?q=is%3Apr)
