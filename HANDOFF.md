# Ethen UI 项目交接

## 当前入口

菜单先在相邻项间移动，再移出并返回，确认高亮在原位淡出、淡入。按住更多按钮，确认图标随按钮一起缩小，松手后恢复。按住收藏拖到置顶，移出、移回再松手，仅落点的底色、图标和文字同步按下，只执行一次置顶。点外部关闭，选项和触发面都不应重亮。日期示例以浏览器当地今天初始化，下文的 12 月用例固定到 2026-12-18。表格使用列级 `maxWidth`，长内容与表头一起检查。日期分段对照 2026 / 12 / 12 和 1、18、21、31 的字形中心，数字框、斜杠和外框间距应稳定。用方向键和滚轮往返 9、10、11，再快速连续切换 20、21、22 并反向，保留的数字移动时不变淡，变化位淡换，减动效时直接更新。数字可编辑，点斜杠和框内留白可打开日历。Tab 正反向核对触发面、排序列、复选框与日期焦点。让菜单在按钮上下两侧分别开合，中途按 Esc，看图标和浮层能否平滑返回，表格排序时长短行程应同时起步。选 19 日再向前翻月，核对原行位置。点标题收回 12 月，改选 1 月，检查落点与展开。

从两套展厅搜索「操作菜单」「数据表格」「日历与日期选择」。照片右键与更多按钮共用动作，鼠标停在置顶后按方向键，确认单项高亮与退出中的命令名称。表格示例启用 `selectOnRowClick`，初始按名称升序，切到张数先降序，检查连续换序、行交叉时的可读性、点行和 Tab 顺序。检查日期框外空白、分段滚轮、小挂历逐位更新、选中今天的圆点和标题切月。连续点两次标题，核对月份文字往返与月格收展。再点已高亮的 12 月，月份也应移至标题。改选 16 日，选中底色应先移动，弹层随后淡出。用 Esc 返回时不改日期。展开日期卡可联动常驻月历，短窗口复查六周月份的末日。公共接口、值格式与受控边界见[组件手册](COMPONENTS.md#操作菜单)。这些条目在 PR #28 之后的工作分支上，未随正式展厅发布。

导航与重排的复验入口是两套展厅的「分页导航」「阅读排版」「接入项目」，以及默认套的「折叠面板」。先检查键盘和滚轮，再连续收窄、放宽及反向拖动窗口。检查文字让位、焦点随卡片保留及减少动效，详见[维护约定](docs/MAINTENANCE.md)。

展厅搜索「分页导航」可检查两套路径、翻页和键帽。新增展厅示例的检查清单见[维护约定](docs/MAINTENANCE.md#新增展厅条目)。默认展厅按示例数组顺序展示，玻璃手势表仍需逐项登记。

从 `3745042` 继续的稳定布局与混合输入检查见[设计规范](DESIGN.md#设置条目的留白)和[输入切换回归](docs/MAINTENANCE.md#指针能力和输入切换)。复验默认「开关与复选」请固定 1234 × 1261、深色，在同一页切换鼠标与触控。五行各 44px，加分隔区共 237px。设备适配仅供宿主显式启用。两套内联搜索建议在适配容器内也保持至少 44px 行高，复验脚本见 `scripts/check-device-layout.mjs`。

两套展厅和交互样板的一级滚动条默认浮层，使用 `?rail=reserve` 对照留位。运行 `npm run test:browser` 中的 `document-rail-controls-and-gutter` 和 `gallery-detail-motion-and-sheet-slider` 复核显隐、留位与切页。

两套界面统一字体角色，接入应用需[从官方单独准备 MiSans](README.md#在接入项目内置字体)。仓库与安装包只带三款 OFL 字体。普通 CI 走 Noto 回退，[字体专项](docs/MAINTENANCE.md#字体与截图复核)需私有原件。线上展厅独立更新。

独立图标复验以 `7684d43b` 为对照。运行 `npm run review:icons` 查看 [图标与动效](docs/verification/details-2026-12-14.md#独立图标预览)，产物只用于单独复核。

细节工作分支 `work/detail-icons-motion-2026-12-14` 继承已上线整理版 `be68f504`。本轮涉及两套图标、滚动条、默认交互动效与玻璃滑块。补充截图对应的抽屉直边、搜索叠放、页签图标、折叠区行间线和文字选择在 `280d437a` 复核。请按[验收记录](docs/verification/details-2026-12-14.md)比较，源码与线上展厅独立。

主线基准为 `511b803b`。#23 合入两套组件的[设计、动效与交互修正](docs/verification/design-motion-2026-12-12.md)，#24 将两套主题与展厅的首次打开改为深色。显式浅色和跟随系统仍可用。

组件更新时，请从[验证索引](VALIDATION.md)核对对应提交和测量范围。更新展厅时，从干净提交运行 `npm run verify` 和 `npm run stage:gallery`，仅使用命令最后输出的静态目录。两站共用该目录，部署提交与源码提交分别登记。[发布文件边界](docs/MAINTENANCE.md#展厅交付)

上一轮云端审查以已合入 #21 的 `73e67c0` 为主线起点，审查分支为 `audit/public-components-2026-12-10`。两套风格及全部 78 项公共导出的视觉与兼容基准是 `bcea826`。PR #22 保留 `25a9526` 中的行内搜索优化。`b96b50b` 将 DataListPage 恢复为主线实现，以支持新数组复用已更新的行对象。真实安装、窄屏玻璃菜单、严格类型组合、前后实测和视觉对照见[逐项审查](docs/verification/public-components-2026-12-10.md)。

- [私有展厅](https://ethen-ui-gallery.ethengod.chatgpt.site/)与 [GitHub Pages](https://ethengod.github.io/Ethen-UI/) 均与主线合并独立。
- [仓库](https://github.com/EthenGod/Ethen-UI)：先核对 `git rev-parse HEAD`。不要把工作分支、主分支和在线展厅当成同一版本。
- [项目地图](PROJECT_MAP.md)、[维护约定](docs/MAINTENANCE.md)、[开放问题](docs/handoff/ISSUES.md)：分别查位置、长期契约和未验证边界。
- [接入指南](AI_INTEGRATION.md)、[组件目录](catalog.json)、[组件手册](COMPONENTS.md)：接入者使用实际安装版，并在目标项目记录所选风格、范围、环境与验收要求。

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

两套主题未传 mode 时默认深色；跟随系统需明确传入 mode="system"。修改展厅默认明暗时，同步入口 HTML 的首帧和查询参数读写，复验浅色系统下的首开和手动切换后进入影集。

范围和环境边界见[验证索引](VALIDATION.md)。早期已绑定版本的报告仍在 [docs/verification](docs/verification/)；旧交接内容用 Git 历史追溯，不把历次候选当成当前待办。

## 版本沿革

2026-11-30 的交接基线：当时线上展厅 v3 对应 `5ad9538`，私有 GitHub 的 `main` 为早期迁移版 `ccca329`。Windows 接手时以恢复的本地源码 `9f005ef` 开始。早期工作台、分类动效与页面组合的展示文件可在原源码历史 `5ad9538` 的 `preview/demo-sections.tsx`、`preview/gallery/effects.*` 和 `preview/gallery/recipes.*` 找到。

历史 GitHub 审查快照 `c4176f6`、`1b78a19` 和 `02c8b44` 分别对应本地 `dcb049c`、`87d41ef`、`29d5e2c`。审查快照与原本地历史的提交号不同。交接时用 `git rev-parse HEAD` 核对正在运行的源码，远端分支及合并状态以仓库和 PR 记录为准。线上部署单独核对。[EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI) · [PR 记录](https://github.com/EthenGod/Ethen-UI/pulls?q=is%3Apr)
