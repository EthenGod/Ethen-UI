# Ethen UI 项目交接

## 当前入口

先用 `git status --short --branch` 和 `git rev-parse HEAD` 核对分支与提交。工作分支提交、预览和两处正式展厅分别登记。

- `work/notes-toast-polish` 从 `85a3759` 建立。上一版私有展厅 v60 对应 `0901877`，间距与材质为 `9884d56`，通知滚动容器及回归脚本为 `042babd`。先看[玻璃列表间距与通知材质](VALIDATION.md#玻璃列表间距与通知材质)。检查开关与文件行的间距，按住堆叠通知再拖开、折返，对比明暗背景。另见[通知侧滑渐隐与玻璃标签页](VALIDATION.md#通知侧滑渐隐与玻璃标签页)。通知左右拖至一半，停住、松手、反向接手，留意上下边框、关闭键和接触光。玻璃展厅连续按方向键切换文件列表，复查图标、键盘焦点和底板是否稳定。另见[通知投影与小尺寸镜片](VALIDATION.md#通知投影与小尺寸镜片)。用均匀浅色背景对照通知左右侧滑、上下拖动及松手后原有裁切位置的阴影，检查绘制区能否点击穿透。玻璃下另试连续展开、收拢和计数跨入四位。另见[通知直接拖动与边界回弹](VALIDATION.md#通知直接拖动与边界回弹)。连续切换置顶，直接上下拖动通知正文。短列表松手应回到原位，长列表要检查两端的拉力、松手回弹和中途反向接手。横滑时检查退场卡片的层级。横屏展开长列表，让顶栏滚出再返回。玻璃版对照深浅色下的照片说明、进度环、独立方框、最近影集与通知。另见[通知范围与玻璃反馈](VALIDATION.md#通知范围与玻璃反馈)。连续切换置顶，展开通知并滚到首尾，缩窄窗口或切到横屏复查顶栏。对照两种明暗模式下玻璃输入框、独立方框、影集列表、通知和记录。另见[通知松手与正文回中](VALIDATION.md#通知松手与正文回中)。左右各试一次短促快甩、慢拖、停顿再松手和回拉。按住前排时下一条显示内容，横拖后松手观察先平移再淡出。焦点切换时复查正文回中。另见[滚动条圆头与通知回弹](VALIDATION.md#滚动条圆头与通知回弹)。滑块与圆弧应同色响应悬停和按压。输入框失焦后正文轻移，行尾不换行。按住通知正文观察缩小，横拖后提前松手，回弹中再按住并反向拖。另见[滚动回拖与分段换行](VALIDATION.md#滚动回拖与分段换行)。用 91 个 a 验证触底后从滑块侧面回拖和圆弧滚轮。再在首行输入一句短说明，换行保留长段，改宽比较同一输入框内两种过渡。用玻璃深浅两色对照「最近影集」的首尾滑块。另见[计数收尾与长文改宽](VALIDATION.md#计数收尾与长文改宽)。将照片说明从 1079 字增至 1080 字，观察四位计数的收尾。滚到中段或文末，来回调整宽度，检查滚动位置、圆弧和滑块。在两套展厅的「多行输入与复选」切换方向与提示时机，在「确认与通知」连续切换置顶，再拖回、侧滑或展开通知。打开「通知记录」对照动画最后一帧，再将「最近影集」滚到底。按[计数位移与日期基线](VALIDATION.md#计数位移与日期基线)复查计数跨位时的弧长与数字位置、挂历与日期分段切换前后的高度、分页数字和搜索列表边缘渐隐。工作分支与 GitHub Pages 独立。
- 待审分支 `work/collection-performance` 基于主线 `92dc3e7`，组件源码 `c18cc80`。先看[菜单刷新与表格更新](docs/verification/collections-2026-12-26.md)。检查菜单更新时的焦点、退场图标与文案，千行表旁输入时的选择与回调，排序中途数据改序时的首帧。两套展厅合计 CPU 相对主线未稳定下降。未更新线上展厅。
- PR #30 已合入主线。可从两个入口检索「表格 排序」「批量选择」，切换效果预览与代码，检查计量列顺序和勾选。另测列表更新中打开详情立即按 Esc。见[组件检索](VALIDATION.md#组件检索)和[增量更新与计量列](VALIDATION.md#增量更新与计量列)。
- [第三轮验收](docs/verification/collections-2026-12-21.md#分支验收)的组件源码为 `09c7984`。七项展厅操作对照 v39，千行表格对照 `ac8704d`。优先在目标设备复核换向首帧。另可按[菜单高光折返](docs/verification/collections-2026-12-21.md#菜单高光折返)和[改选日期后立即重开](docs/verification/collections-2026-12-21.md#改选日期后立即重开)复查中断场景。
- 在展厅 `#default` 与 `#glass` 搜索「操作菜单」「数据表格」「日历与日期选择」。[组件手册](COMPONENTS.md#操作菜单)列出值格式和受控边界，[复验清单](docs/MAINTENANCE.md#操作菜单数据表格与日历)按交互归类，[验证索引](VALIDATION.md)记录实测版本与环境。
- [私有展厅](https://ethen-ui-gallery.ethengod.chatgpt.site/)与 [GitHub Pages](https://ethengod.github.io/Ethen-UI/) 均与主线合并独立。
- [仓库](https://github.com/EthenGod/Ethen-UI)：先核对 `git rev-parse HEAD`。不要把工作分支、主分支和在线展厅当成同一版本。
- [项目地图](PROJECT_MAP.md)、[维护约定](docs/MAINTENANCE.md)、[开放问题](docs/handoff/ISSUES.md)：分别查位置、长期契约和未验证边界。
- [接入指南](AI_INTEGRATION.md)、[组件目录](catalog.json)、[组件手册](COMPONENTS.md)：接入者使用实际安装版，并在目标项目记录所选风格、范围、环境与验收要求。

## 表单、确认与反馈

`work/essential-controls` 基于 `92dc3e7`，独立于性能优化分支。两套展厅可搜索「多行输入」「重要确认」「滚动区域」，检查表单提交、归档后撤销和键盘滚动。玻璃展厅另测「标签页」「交互浮层」。运行 `npm run check:consumer -- --browser` 检查真实安装后的两套独立样式、弹窗通知播报节点、焦点与双轴滚动。见[组件手册](COMPONENTS.md#确认与通知)和[分支复验](docs/verification/essential-controls-2026-12-26.md)。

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

- `be68f504` 之后的图标、滚动条、控件动效与玻璃滑块见[细节验收](docs/verification/details-2026-12-14.md)。抽屉、搜索、页签、折叠区和文字选择复核于 `280d437a`。
- #23 合入[设计、动效与交互修正](docs/verification/design-motion-2026-12-12.md)，#24 将两套风格首次打开改为深色。当时对照提交为 `511b803b`。
- #21 后以 `73e67c0` 开始的[公共组件审查](docs/verification/public-components-2026-12-10.md)以 `bcea826` 对照 78 项导出。#22 保留 `25a9526` 的行内搜索优化，`b96b50b` 恢复 DataListPage 对新数组复用已更新行对象的支持。

2026-11-30 的交接基线：当时线上展厅 v3 对应 `5ad9538`，私有 GitHub 的 `main` 为早期迁移版 `ccca329`。Windows 接手时以恢复的本地源码 `9f005ef` 开始。早期工作台、分类动效与页面组合的展示文件可在原源码历史 `5ad9538` 的 `preview/demo-sections.tsx`、`preview/gallery/effects.*` 和 `preview/gallery/recipes.*` 找到。

历史 GitHub 审查快照 `c4176f6`、`1b78a19` 和 `02c8b44` 分别对应本地 `dcb049c`、`87d41ef`、`29d5e2c`。审查快照与原本地历史的提交号不同。交接时用 `git rev-parse HEAD` 核对正在运行的源码，远端分支及合并状态以仓库和 PR 记录为准。线上部署单独核对。[EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI) · [PR 记录](https://github.com/EthenGod/Ethen-UI/pulls?q=is%3Apr)
