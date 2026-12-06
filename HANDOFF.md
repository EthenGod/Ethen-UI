# Ethen UI 项目交接

在玻璃首页观察音量滑块从长按、起拖、反向到停住。镜片的轮廓可轻微横向拉伸，内部折射采样尺寸保持固定，发光条略后随。无线连接开关的放大短胶囊在长按和移动时使用同一清透材质。页面主滚动条离开视口后淡出，可见窗口在未取得焦点时收到并消耗滚轮输入也会短暂显示。

v29 可从两套首页「全局搜索」及影集「查看实现」点击二级纵向、横向轨道。改变内容长度或窗口尺寸可复查滑钮长短过渡。玻璃展厅从 67% 音量长按、拖动再停住，开关用同一手势比较长按和拖动时的胶囊形状。

v28 的页面滚动条只给正文让位，标题栏保持按窗口居中。默认浅色可对照静止、悬停、滚动和点击轨道。玻璃展厅可切换三种壁纸，再试 48% 音量附近长按与折返，以及「无线连接」切换时的镜片。

v27 可从玻璃展厅的 66% 音量对照静止、长按和双向拖动，观察光条先后到位。普通点击或按空格切换「无线连接」可对照切换中途的清透镜片。两种风格的页面滚动条可在指针离开、返回和触控滚动时复查显隐与正文居中。

v26 的玻璃音量滑块可在 68% 按住、拖回、停住和折返。玻璃开关可按住胶囊左右拖到目标侧，放开才确认。右侧玻璃滚动条可切换三种背景、分别观察静止和滚动。

打开玻璃展厅的「滑块」卡，将「声音／音量」置于 61%。可按住镜片、拖回同一刻度再松手，比较静止柔化、按压透光和退场。浅色默认滚动条可从首页以及抽屉或代码浮层复查同色滑块。玻璃「开关」卡可对照常态胶囊、长按透色及两端切换。

在两套展厅可拖页面滚动条并观察活动亮度的入场、退场和快速折返。选择「全局搜索」可复核二级纵向滚动，「最小用法」可复核横向滚动。玻璃开关的互动材质集中在拇指，可从「开关」卡和「侧拉框」抽屉复查。

缩放窗口可从两套展厅和影集复查：连续尺寸随窗口变化，跨断点时可见组件用短位移衔接，活动浮层、拖拽和减少动画路径即时布局。接入指南的下载为原生链接，代码区可选字和复制，已有选区不会被浏览器拖成预览图。骨架占位采用同一条局部高光。

两套展厅的「搜索组件」以一个羽化开口覆盖字段、候选和结果区。点主展厅「全局搜索」或按 Ctrl/⌘ + K、/ 即可查找并打开真实组件详情。`?sample=search` 兼容旧书签，`?sample` 进入影集。两种搜索均可从对应包入口导入。二级滚动条在同一次滚动中实际累计消耗 128 CSS px 时显示。两套新增可切换的封面骨架加载示例。玻璃鼠标光的历史基准见[搜索与光照](docs/verification/gallery-v16.md)。

上一轮在原有阅读展厅和影集入口复查了明暗切换、玻璃滑块、展示框拖动与弹层可读性。组件清单、前后指标和重跑入口见[全库复查](docs/verification/gallery-v14.md)。

## 展厅批注复核

玻璃展厅的「保存更改」「阅读预览」和指南「下载组件库」共享主操作材质。通过「骨架加载」的两个查看动作可测试固定几何的双向淡变。阅读正文、指南安装命令和代码区保留原生选字。

玻璃卡片「收藏 Ethen Studio」单独按压或拖动时，只由收藏按钮变形和接收接触光。可从卡内标题直接拖整张小卡，或在顶栏从风格分段试两层联动。阅读预览按钮柔光仅随可见键盘焦点出现，玻璃滚动条滑块保持透明轨道并略增透光。[物理范围和配对约定](docs/MAINTENANCE.md#玻璃物理作用范围)

打开「全局搜索」后可拖结果面，从窗口外释放再回来应可立即开始下一次拖动。结果区滚动条、文本选字和代码复制可独立操作。首页的「交互样板」与「全局搜索」用同一套轻量入口，悬停或键盘聚焦时可查看搜索、展开预览和下载的局部图标反馈。封面示例可以重放骨架到内容的过渡。

从阅读区打开玻璃字号菜单，退出途中立即再开。移过标题字段并按住，可在三种背景下观察随指针移动的局部光。[下拉、提示与光效的对照和复验](docs/verification/gallery-v13.md)

v11 的四处批注可从「点开浮层」「阅读预览」、玻璃的「工作空间」和「版面设置」复看。[同视口的前后测量](docs/verification/gallery-v12.md)

玻璃阅读区可试焦点和顶栏拖动；两套的「新建项目」「版面设置」及相邻提示可检查退出、折返和回焦。两批批注在同一工作分支依次整合。[逐项复验与重跑](docs/verification/gallery-v11.md)

v10 调整了玻璃表单焦点、浮层底部操作和音量轨道。打开玻璃展厅，在阅读区切换标题和字号的焦点，打开「版面设置」，然后在「滑块」卡里拖动音量即可复看。[v9 同尺寸对照与复验](docs/verification/gallery-v10.md)

私有展厅 v9 从 v8 的实际入口对照了正文字号菜单、玻璃顶栏抓取和滚动条背景。混合输入时，用哪种设备打开菜单会决定这一次的行高。[三处对照与复验](docs/verification/gallery-v9.md)

v8 从已发布的 v7 复现字号选单、滚道顶边、玻璃标题岛子控件拖动和背景色样，并从两套影集复查过渡与反馈。云端构建和复验命令见[四处前后对照与动效验收](docs/verification/gallery-v8.md)。

私有展厅 v6 的八项反馈已经对应到实际控件。离线展厅仍在 `out/Ethen-UI-Preview.html`，同尺寸对照使用 `artifacts/v7-review/pairs/index.html`。本轮另查了两套影集、阅读首屏、展厅卡片和独立示例的状态变化。[八项及动效复验](docs/verification/gallery-v7.md)

工作分支以上一版私有展厅 v5 的 `1323bb5` 为对照。双击构建后的 `out/Ethen-UI-Preview.html` 可以进入两套展厅；本机采集的 `artifacts/annotations/pairs/index.html` 可逐项对照相同操作。截图按运行时资产校验，线上只包含产品展厅和接入下载。[九处批注](docs/verification/gallery-annotations.md) · [27 条设计核对](docs/verification/annotation-tips.md)

## 从本机展厅接手

`work/control-refinements` 在 `eabb77b` 和 `590aab1` 的同尺寸展厅上复核了筛选卡片互挡、长玻璃选单的收起方向、搜索清除键和放大字号后的布局。宽窗搜索「输入」后立即清空，或在 320px 窗口放大浏览器默认字号，打开「版面设置」试选行距。[本轮三版对照](http://127.0.0.1:4184/vibe-review/) · [上一轮两版对照](http://127.0.0.1:4184/control-refinements/)

本机生产预览使用端口 4184。两套展厅的首屏都可以编辑文档标题、调字号、打开阅读预览和版面抽屉。从「交互样板」进入影集，可换画幅、查看封面和实际表单源码。展厅卡片上的「最小用法」用于接入组件。[默认展厅](http://127.0.0.1:4184/?mode=light#default) · [液态玻璃展厅](http://127.0.0.1:4184/?mode=dark#glass)

`9be4a14` 是本轮整理前的本机基线。打开动效对照可比较它与 `255d6e3` 的同一操作，支持同步慢放和逐帧检查。覆盖范围与实测环境见验证记录，外观仍待 Ethen 复核。[动效对照](http://127.0.0.1:4184/motion-review/) · [验证记录](VALIDATION.md) · [开放问题](docs/handoff/ISSUES.md)

从全新 checkout 开发可沿用已验证的 Node.js 24.22.x。源码工具链与成品包各自的 Node 版本要求见 [README](README.md#开发与验证)。在仓库根目录安装依赖、构建并启动 4184 预览。

```sh
npm ci
npm run verify
npm run review:build
npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort
```

构建生成组件库 `dist/`、可直接双击的 `out/Ethen-UI-Preview.html` 和供消费项目安装的 `out/downloads/`。独立示例通过本机服务的 `/review/` 打开。已有本机回放的 checkout 还保存了 `artifacts/` 下的原始证据，普通 Git 克隆只含生成、采集与复验脚本。[构建与归档约定](docs/MAINTENANCE.md) · [可操作示例](http://127.0.0.1:4184/review/)

浏览器测试使用 Playwright Chromium。首次使用可运行 `npm exec -- playwright install chromium`，也可以将 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向本机 Chrome。另开终端运行 `npm run test:browser` 和 `npm run review:motion -- http://127.0.0.1:4184/ .`。开发时使用 `npm run dev`，端口以 Vite 的输出为准。

## 组件与来源

包名为 `@ethengod/ui`，使用 ESM、React 19 和锁文件中的依赖。默认入口使用 HeroUI 3.2.8 的组件与 `Theme`，玻璃入口使用 `GlassTheme` 和独立样式。玻璃材质源自 Desktop-UI-Kit 的固定提交 `6e2c8a657069e7e8a73dc69a2fae6f25241def5b`，沿用 GPL-3.0-only。分栏、动效和页面组合按需引入。[组件手册](COMPONENTS.md) · [来源与许可](THIRD-PARTY.md)

展厅有 13 张默认卡和 11 张玻璃卡。独立示例补查表单、动效、页面组合以及文档中的实际程序。机器目录按真实公开入口登记组件、主题和 hook，当前 78 个运行时导出包含两套页内与全局搜索。[项目地图](PROJECT_MAP.md) · [AI 接入](AI_INTEGRATION.md) · [组件目录](catalog.json)

接入项目在自己的 `AGENTS.md` 记录页面范围、风格、目标环境和业务验收要求。后续改动界面时，按这些要求读取实际安装版本的指南和组件目录。

## 历次验证

| 本机复验 | 查看内容 |
| --- | --- |
| [动效与切换](docs/verification/gallery-motion.md) | 10 组录像，含中途反向、懒加载取消、列表刷新和减少动效 |
| [组件细修](docs/verification/component-polish.md) | 16 种状态的宽窄窗、深浅色同尺寸对照 |
| [320px 定点复核](docs/verification/scrollbar-review.md) | 原生滚动条、三个玻璃背景下的文字对比、最小用法与复制 |
| [两套组件库巡检](docs/verification/design-audit.md) | 22 张展厅卡、独立示例、71 个导出的消费位置、宽窄矮窗截图 |
| [阅读排版](docs/verification/reading-gallery.md) · [影集双样板](docs/verification/windows-cover-samples.md) | 首屏试用、状态切换、快速重开、来源与安装验证 |
| [2026-11-30 工程记录](docs/verification/handoff-2026-11-30.json) · [早期运行记录](docs/verification/2026-11-30-runtime-baseline.md) | 恢复展厅源码时的检查与此前的 Chromium 观察 |

## 版本沿革

2026-11-30，Ethen 要求「仔细整理一下项目，准备交接」。当时线上展厅 v3 对应 `5ad9538`，私有 GitHub 的 `main` 为早期迁移版 `ccca329`。Windows 接手时以恢复的本地源码 `9f005ef` 开始。早期工作台、分类动效与页面组合的展示文件可在原源码历史 `5ad9538` 的 `preview/demo-sections.tsx`、`preview/gallery/effects.*` 和 `preview/gallery/recipes.*` 找到。

历史 GitHub 审查快照 `c4176f6`、`1b78a19` 和 `02c8b44` 分别对应本地 `dcb049c`、`87d41ef`、`29d5e2c`。审查快照与原本地历史的提交号不同。交接时用 `git rev-parse HEAD` 核对正在运行的源码，远端分支及合并状态以仓库和 PR 记录为准。线上部署单独核对。[EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI) · [PR 记录](https://github.com/EthenGod/Ethen-UI/pulls?q=is%3Apr)
