# 验证状态与证据

## 增量更新与计量列

`405cb69` 通过 `npm run verify` 和 `npm run review:build`。隔离构建与提交的文件树相同。Node 24.24.0、npm 11.21.3 下有 344 项测试、94 个运行时导出、36 个示例，独立安装消费通过。对照上次检索版 `89a3469`，展厅 `out/assets` 下的 JS 文件逐个 gzip 后合计由 376112 变为 376184 字节。这是构建体积，不能推算首屏耗时。

- 从两套展厅搜索「表格 排序」，放大表格，按张数降序、全选，切到「最小用法」后返回。改前 Chromium 从四行选中变为一行并回到影集升序。改后 Chromium、Firefox、WebKit 保留四行选择和 32、18、12、7 的顺序，仍可换向。关闭后从代码入口重新打开，首次切到预览时显示初始状态。最终版另用 Chromium 执行两种风格的 `checkDataTable`，覆盖 1189 和 320 像素宽，窄屏启用触摸模拟和减少动态效果。
- 在 Chromium 两套展厅的放大预览分别修改音量和日期，往返代码与预览三次，原值保持，可用方向键改回。计量列延后到达、后续追加记录、用户换向及方向覆盖在两套表格单测中验证。
- 在列表复验页 `/review/?case=list&mode=dark&long-list=1` 搜「精选」，聚焦第 136 个匹配项。三种引擎切换「更新中」再恢复，行节点、键盘焦点和搜索词保留，该行纵坐标变化 0 像素。更新时仍能打开详情。抽屉取得焦点后 Esc 可退出，加载、错误和重试也通过。当时发现的入场 Esc 问题见下方复验。
- 以上为本地构建的针对性复验，未运行全量浏览器和设计截图套件，未接真实后台、实机触屏或线上站点。

### 详情抽屉入场复验

在 `main` 的 `f677da9` 上，Chromium 从第 136 个匹配项按 Enter 打开详情，抽屉刚可见就按 Esc，3 次均落到 body 且未关闭。`389ca86` 普通与更新中各 3 次表现一致。焦点进入后再按能退出。该问题早于本轮改动。

详情抽屉复用 `useDialogEntryEscape`，把入场监听挂在抽屉外层，保留 HeroUI 的拖动引用与聚焦时机。修复后 Chromium、Firefox、WebKit 在普通和更新中各复测 3 次，18 次均首次关闭并回焦原行。用 `scripts/motion-recipes-check.mjs` 复跑时保留首次可见即按 Esc 的条件，避免先等待焦点而漏检。

在 Chromium 的 320 × 700 触控模拟下，还复现了提前关闭后透明遮罩残留。React Aria 裁切尚未解除时，延后的入场处理取消了正在等待的退出过渡。仅对这个仍隐藏的详情遮罩复用浮层保护规则。普通和更新中交替连续开关 60 次，全部退出并回焦。页面动效脚本增加遮罩卸载断言，普通动效的三种尺寸、应用和系统减少动画共五组通过。

## 组件检索

`89a3469` 与隔离构建的 Git 文件树一致。Node 24.24.0、npm 11.21.3 下 `npm run verify` 通过 339 项测试、94 个导出、36 个示例和独立安装消费检查。`npm run stage:gallery` 在本地通过，未部署。

- 对照 `f677da9`，默认与玻璃展厅页内「排序」原本命中表格，「表格 排序」「批量选择」均为空，全局「批量选择」也为空。修复后 Chromium、Firefox、WebKit 在 1143 × 1261 深色下分别命中当前风格表格。全局搜索「批量选择」回车打开详情，全选后点击「张数」，四行仍勾选且依次为 32、18、12、7。
- Chromium 另跑 `checkGallerySearch` 和 `checkSpotlightInput`。覆盖两套风格、宽窄屏、输入法与键盘交互。仅针对检索回归，未重跑完整浏览器套件。网页脚本合并后 gzip 体积在同一环境由 371450 增至 371682 字节，未测线上加载耗时。

## 操作菜单、数据表格与日历

[第三轮验收](docs/verification/collections-2026-12-21.md#分支验收)的组件源码 `09c7984` 通过 326 项单测、122 项浏览器检查和安装包消费构建。与 v39 的[七项展厅操作](docs/verification/collections-2026-12-21.md#七项展厅操作)相比，主线程 CPU 中位数比值为默认 1.71×、液态玻璃 3.33×。相对 `ac8704d`，[千行玻璃表格](docs/verification/collections-2026-12-21.md#千行表格的收尾对照)换向任务耗时从 464.4 降至 219.4 ms，首个新顺序画面没有稳定提前。

- [千行表格诊断](docs/verification/collections-2026-12-21.md#千行玻璃表格为何慢)对照静止和中途换向，分开看移动行、重新布局、启动动画与捕获新画面。
- [连续操作和焦点交接](docs/verification/collections-2026-12-21.md#连续操作和焦点交接)、[关闭后的回收与中断](docs/verification/collections-2026-12-21.md#关闭后的回收与中断)及[退场途中重开与宿主更新](docs/verification/collections-2026-12-21.md#退场途中重开与宿主更新)覆盖键盘、指针、焦点和脱离页面的节点。
- [输入草稿时的日期组件](docs/verification/collections-2026-12-21.md#输入草稿时的日期组件)列出 `cd9113f` 的局部收益。[改选日期后立即重开](docs/verification/collections-2026-12-21.md#改选日期后立即重开)和[菜单高光折返](docs/verification/collections-2026-12-21.md#菜单高光折返)分别验证 `5f9cb51` 和 `09c7984`。

[第二轮复验](docs/verification/collections-2026-12-20.md)对照 `e170371` 和 `ff177c9`。两套入口的七项操作中，五组默认风格的主线程 CPU 中位数下降 1.6%，液态玻璃上升 13.2%。另与 v39 直接对照 3 组，七项 CPU 比值为 2.19× 和 3.39×。千行排序、弹层卸载和跨引擎拖动另列。

[性能对照、交互回归和复跑方法](docs/verification/collections-2026-12-19.md)记录私有预览 v39 的 `411c3d4` 与工作分支源码 `741a522`。五组交替测量中，七项展厅交互合计的主线程 CPU 用时在默认风格与液态玻璃下分别降至原来的 43% 和 29%，整体仍未达到 10 倍目标。千行玻璃表格反向排序的任务耗时增加，详见[响应与动画](docs/verification/collections-2026-12-19.md#反向排序的响应与动画)。

## 分页与键盘焦点

[键盘逐项记录](docs/verification/keyboard-focus-2026-12-16.md)覆盖两套风格的公开入口、列表收缩和路径过渡。

## 图标、动效与展厅细节

两套风格的[复验入口和结果](docs/verification/details-2026-12-14.md)按首轮九处反馈、补充四处标注、文字选择及独立图标预览登记，起点为已发布的整理版。

## 全局搜索与展厅交付

[父页面刷新与键盘对照](docs/verification/spotlight-refresh-2026-12-14.md)记录 `511b803b → 5ad38b74` 的两套组件数据及复现方法。展厅从同一提交单独生成可分发目录，操作和核对方式见[维护约定](docs/MAINTENANCE.md#展厅交付)。

## 设计、动效与交互复验

工作分支组件源码 `50747f9f2de9`，展厅与完整浏览器检查 `8f27a3fef46d`，浮层位置专项检查 `70fbd5af8c0b`，对照已合入 #22 的 `7707df5`。[复验记录](docs/verification/design-motion-2026-12-12.md)列出 78 项公共入口、两套风格的状态和方向、安装与交付检查、同条件计时和未测环境。线上展厅和注册表版本独立追踪。

## #22 独立审查

[逐组件、动效、接入及性能复验](docs/verification/public-components-2026-12-10.md)记录 `bcea826 → 25a9526` 的同条件测试。包括已合入 #21 的基准、Linux 三种浏览器、真实安装与 SSR/hydration、逐项边界和独立性能数据。以下保留各自部署和历史基准。

## 私有展厅 v36 基线

私有展厅 v36 对应 GitHub 源提交 [`4cb7e52`](https://github.com/EthenGod/Ethen-UI/commit/4cb7e52e4dd29a96a3688bce1a2c0c97a30ff805)。[同提交 CI](https://github.com/EthenGod/Ethen-UI/actions/runs/47811668363/job/146617234349) 通过 50 项单测、99 项 Chromium 回归、恢复路径、抽屉手势和两套 HTTP／离线入口。图标复验与复现命令见 [v36 记录](docs/verification/icon-motion-v36.md)。该轮未测试 Windows 实机、Safari 和真实触屏。

## 此前的第二轮性能复验

[第二轮性能复验](docs/verification/component-performance-round2.md)分别记录逐组件场景、生产入口的专项耗时、视觉与设备范围。

## 历史验证

工作分支的两套展厅搜索、玻璃卡片拖动与场景照明按同一基线复验。见[交互与光学测量](docs/verification/gallery-v15.md)。

主题、滑块、阅读展示框、浮层及光学缓存的实测见 [v14 全库复查](docs/verification/gallery-v14.md)。

## 私有展厅 v12 之后的菜单与光效

在两套阅读展厅复查选择、关闭、再打开和抽屉回焦，并在三种玻璃背景上对照局部光和键盘焦点。[实测条件与复验方法](docs/verification/gallery-v13.md)

## 私有展厅 v11 之后的四处反馈

两套展厅在 1226×1200 的同一视口复查浮层、标题、输入焦点和关闭键，另有窄窗与键盘复验。[实测记录](docs/verification/gallery-v12.md)

## 私有展厅 v10 之后的两批反馈

两套展厅成对检查弹层、提示、卡片标题、收藏与搜索，另查玻璃材质、顶栏和默认文件行。[条件、测量和覆盖范围](docs/verification/gallery-v11.md)

## 私有展厅 v9 之后的三处反馈

云端从玻璃阅读区和音量卡核对焦点轮廓、底部按钮间距与滑块两端的填充。[测量、操作与验证范围](docs/verification/gallery-v10.md)

## 私有展厅 v8 之后的三处反馈

在同一展厅比较鼠标与触屏打开的字号菜单、抓住标题栏子控件的形变以及壁纸右缘的实际像素。运行环境、前后数据和复验命令见[展厅 v9 交互复验](docs/verification/gallery-v9.md)。

## 私有展厅 v7 之后的四处反馈

从真实组件重放标题岛六个拖动起点、主次滚动条、阅读字号和三种玻璃场景。两套展厅和影集另查反馈位移、切换及减少动效。[测量与复验入口](docs/verification/gallery-v8.md)

## 私有展厅 v6 之后的八处批注

基线为 `6ad2f29`。对照脚本从真实入口触发菜单、抽屉、复选框、分栏、滚动与拖动，照片保留在本机。动效复查另覆盖快速回退、表单提交与失败恢复。[逐项复验方法和范围](docs/verification/gallery-v7.md)

## 私有展厅 v5 之后的九处批注

同条件比较已上线的 `1323bb5` 生产文件和本修订的实际展厅，另在单文件预览、窄窗触控模拟和独立示例中检查交互。九处证据包含默认菜单的行高、输入框的聚焦尺寸、分栏键盘态和六种玻璃背景的边缘取样。[对照方法与证据位置](docs/verification/gallery-annotations.md) · [27 项官网建议复核](docs/verification/annotation-tips.md)

## 本机动效基线 `9be4a14`

Windows Chrome 158 完成 47 项浏览器回归，37 个独立示例分别在桌面和 320px 窄窗挂载。Chrome 与 Edge 157 分别走通两套风格的 4184 和断网离线入口。工程检查通过 50 项单测、71 个运行时导出、26 段使用公开导入的示例和库外真实 tar 安装。10 组动效录像保存了 `255d6e3` 与 `9be4a14` 的合成帧和输入时刻。[覆盖与复验命令](docs/verification/gallery-motion.md) · [本机回放](http://127.0.0.1:4184/motion-review/)

该轮在矮窗触控模拟中出现过一次关闭后回焦断言超时，随后连续 11 次复测均回到触发点。实体触屏、系统软键盘、读屏器、Firefox 和 Safari 仍需要在目标环境验证。外观取舍由 Ethen 复核。

## 此前的阅读排版与组件库检查

从本地 `dcb049c` 继续，检查两套展厅首屏的键盘、窄窗、减少动效与浮层快速重开。[阅读排版复验](docs/verification/reading-gallery.md)

## Windows 本地小样板（此前记录）

Ethen 已验收本机 `dcb049c` 的默认与液态玻璃“影集封面”。两页使用同一张照片和同一组表单状态。后续展厅的视觉复核见[开放问题](docs/handoff/ISSUES.md)。

全新 checkout 运行 `npm ci` 和 `npm run verify`。45 项单测、69 个实际导出、26 段可复制示例与真实 tar 库外安装通过。Windows Chrome 158.0.8127.89 默认图形配置下 34 项浏览器场景全部通过，覆盖明暗、320/390px、嵌套焦点、弹窗/抽屉关闭及退出中重开，含本地单文件。早期强制软件渲染的帧采样存在限制。[首轮 5 项失败定位、来源对照、退出帧与范围](docs/verification/windows-cover-samples.md)

## 上一次源码交接归档

日期：2026-11-30（Asia/Hong_Kong）。**视觉未通过用户验收。** 工程检查只证明相应范围的代码可用性；没有证明用户认可外观，也没有覆盖所有浏览器。

### 当次工程检查

本次从已保存的 `5ad953892ef2f01e4d9c1fd7224cfe23a167484c` 恢复源码，再完成文档、旧预览清理与验证脚本整理。使用 Node 24.22.3、npm 11.19.1。通过 Git 内容比较确认，`src/`、依赖锁文件、当前展厅入口/样式/皮肤/示例与原基线相同；移除的是未引用的旧预览文件。

| 实际执行项 | 本次结果 |
| --- | --- |
| 依赖恢复 | 官方依赖安装 helper 完成，锁文件未改 |
| `npm run typecheck` | 通过 |
| `npm test` | 7 个文件、45 项通过 |
| 完整构建 | 官方 build helper 运行 `npm run build`，5 个 ESM 入口、声明、两套 CSS、展厅/单文件/下载生成成功 |
| `npm run check:catalog` | 69 个实际运行时导出、2 个 registry 条目通过 |
| `npm run check:examples` | 12 默认 + 10 玻璃 + 2 README，共 24 段；零类型诊断 |
| 示例检查器故障探针 | 临时未知公开 prop 被拒绝，退出码 1；恢复原文后再次 24 段通过 |
| `npm run check:consumer` | 真实 tar 库外安装、公开类型、默认/独立玻璃生产构建、CLI 与规范文件检查通过；默认 306 个有效模块，无 Motion/玻璃/分栏运行时 |
| 脚本语法 | browser-check 与 check-examples 的 `node --check` 通过 |
| 文档与补丁 | 本次入口文档的本地链接存在，`git diff --check` 通过 |

上述步骤按依赖顺序单独执行，覆盖更新后 `verify` 的全部子命令；没有声称额外执行了一次聚合命令。机器摘要见 [本次工程复验](docs/verification/handoff-2026-11-30.json)。

正常网页入口仍为 `assets/index-CYkuDAA8.js`；主 JS 700.42kB（gzip 217.36kB）、主 CSS 519.45kB。构建仍给出大于 500kB 的分块提示，作为性能待办保留。单文件输出为 1 个 JS、1 份样式，约 1.39MB；本次没有在 file:// 打开。

消费者检查完成后只回填交接说明与结果；最终下载归档会重新打包并核对文件内容。组件运行时、公开类型和依赖没有在消费验证后变动。

### 当次引用的历史记录

上一轮工程与真实 Chromium 观测完整保留在 [历史验证说明](docs/verification/2026-11-30-runtime-baseline.md)，机器摘要为 [results.json](docs/verification/results.json)。两份记录均绑定整理前的源码 `5ad9538…`，不能自动套到后续视觉改动。

历史结果包括 45 项行为测试、69 个导出、真实 tar 消费与默认消费者 306 模块、24 段示例类型检查，以及默认/玻璃浮层的有限帧采样、嵌套焦点和窄屏观察。原始临时观测页、截图、消费者工程与完整日志未归档；现存的是总结性记录，不是可重放的完整原始证据包。

### 2026-11-30 当次未覆盖

- 22 场景 Playwright 脚本未执行；本次只修正一个镜片选择器并检查语法。
- 本次未启动浏览器，没有重新声明弹窗关闭闪屏或整页视觉已获验证。
- Safari、Firefox、Electron/Tauri、Next.js SSR、完整屏幕阅读器和真实触摸设备未覆盖。
- 单文件 HTML 生成与引用完整性检查不能代替 `file://` 实际运行。
- jsdom 的 CSS 关闭，媒体查询、观察器和动画在测试中有模拟；45 项单测不验证真实玻璃合成、GPU 帧率或材质观感。
- 没有 CI 或用户已接受的截图基准；glass 保持 experimental。

### 归档版本的复验方法

完整源码解压后，`npm ci`，然后 `npm run verify`。该聚合命令包含 typecheck、unit tests、build、catalog、examples、consumer；不包含浏览器。

`check:examples` 从当前展厅和 README 自动提取代码，使用公开 dist 声明与严格配置，不借用 src 路径或任意 CSS 声明。产物在 `artifacts/examples-check.json` 与同名目录。

先运行 `npm run build`。再运行 `npm run check:consumer`，核对展厅下载的 tar 与本次源码构建相同，并从库外临时项目的 `vendor/` 安装。结果写入 `artifacts/consumer-check.json`。安装依赖需要 npm 缓存或网络。

普通开发环境在生产构建后运行 `npm run test:browser`；受管理 Sites 环境使用受支持的 preview 与 CUA。任何新验证都应记录来源提交、执行环境和未完成项。
