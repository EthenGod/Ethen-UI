# Ethen UI 项目交接

## 动效与切换复核

基于 `255d6e3` 复查了两套展厅、阅读和影集样板、页面组合及独立示例。10 组实际操作录像支持前后同步重播、慢放和逐帧查看。[本机回放](http://127.0.0.1:4184/motion-review/) · [覆盖、测量与复验方法](docs/verification/gallery-motion.md)

## 组件状态与浮层细修

从 `7a90699` 的 22 张实物卡中选出默认反馈、选择控件、滑块，以及玻璃表单和两套浮层。当前本机工作分支提供 16 种状态在宽窄窗、深浅色下的同尺寸原图，等 Ethen 复核。[本机前后对照](http://127.0.0.1:4184/component-polish/) · [验证记录](docs/verification/component-polish.md)

## 320px 展厅复核

基于 `6b78e35` 修正了展厅右侧滚动条与抽屉锁定时的底色。两套展厅的卡片标为「最小用法」，影集单独提供其实际运行的封面表单源码。[本机前后对照](http://127.0.0.1:4184/scrollbar-review/) · [定点验证记录](docs/verification/scrollbar-review.md)

## 两套组件库设计巡检

基于 `29d5e2c` 的本机复核版覆盖 71 个运行时导出、两套展厅、影集样板与可运行示例。展厅和示例提供宽、窄、矮窗的同名对照截图。视觉结论由 Ethen 复核后决定。[巡检与复验入口](docs/verification/design-audit.md)

## 阅读排版与组件库优化（此前记录）

本地工作分支 `work/gallery-controls` 从交付版 `dcb049c` 继续。默认与液态玻璃展厅首屏均可改文档标题和字号，打开阅读预览，在版面抽屉调整行距与图片署名。切换风格保留稿件。原影集封面仍可从“交互样板”进入。

本机项目位于 Documents 下的 ChatGPT/Ethen-UI。使用 `npm run build` 后可双击 `out/Ethen-UI-Preview.html`，或执行 `npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort`。已验收的本地基线 `87d41ef` 对应私有 GitHub 工作分支 `work/gallery-takeover` 的审查快照 `1b78a19`。快照的提交说明记录对应的本地源码提交。

本轮修正了窄栏阅读按钮折行、两套风格切换条错位、跳到组件区的多余空白，以及筛选后数量不更新。可在 320px 宽的展厅搜索“按钮”、清空结果或打开“接入项目”，也可缩短窗口检查指南正文的滚动空间。[组件来源与复验记录](docs/verification/reading-gallery.md)

## Windows 独立分支接手（此前记录）

本地分支 `work/gallery-takeover` 从 Sites 交接提交 `9f005efb34e3a39c63bb5838819454caa624bc12` 继续开发。最新评审对象是默认与液态玻璃各一页的“影集封面”。Ethen 尚待视觉评审，其余组件保留原展厅版本。线上展厅仍为 v3，GitHub main 仍以交接记录中的旧版本为准。

- 从本地展厅标题下进入“交互样板”，或在同一地址打开 `/?sample#default` 和 `/?sample#glass`。构建后的 `out/Ethen-UI-Preview.html` 双击也能进入。
- 编辑封面标题、选择画幅，点击“预览封面”打开弹窗。“查看实现”打开当前风格的抽屉，提供对应组件的可复制表单与来源。清空标题可看错误提示，表单下方可试禁用和等待。
- 两套样板共用封面排版与状态。默认采用 HeroUI 3.2.8 的实际控件。玻璃调用本库从 Desktop UI Kit 固定提交迁入的控件、材质和运行时。两套的顶栏、卡片、控件和浮层分别由各自实现提供。
- 全新 checkout 可运行 `npm ci`、`npm run verify`，然后用 `npm exec -- vite preview --host 127.0.0.1 --port 4183` 启动生产预览。浏览器回归入口为 `npm run test:browser`。已有本机 Chrome 时可将 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向其可执行文件。

本轮范围和结果见[验证记录](VALIDATION.md)与[问题清单](docs/handoff/ISSUES.md)。以下为上一次整理交接时的记录。

交接日期：2026-11-30（Asia/Hong_Kong）。**当前视觉效果未通过用户验收。** 本项目交付的是可继续开发的实现基线，不是已经认可的最终组件库。用户最新要求是“仔细整理一下项目，准备交接”。本次整理停止视觉改动，保留现有行为实现，并梳理源码、验证和未完成事项。

## 1. 接手先看什么

1. 本文：目标、准确版本、启动方式与接续顺序。
2. [问题与验收清单](docs/handoff/ISSUES.md)：区分用户未接受的效果、已确认工程问题与未验证环境。
3. [项目地图](PROJECT_MAP.md) 与 [长期维护约定](docs/MAINTENANCE.md)：定位代码，保留浮层、主题和来源契约。
4. [验证记录](VALIDATION.md)：本次重新执行的工程检查与此前浏览器记录分别列出。
5. [可直接转交下一位开发者或 AI 的任务文本](docs/handoff/NEXT_AGENT.md)。

做业务项目接入时，再读 [AI_INTEGRATION.md](AI_INTEGRATION.md)、[COMPONENTS.md](COMPONENTS.md) 与 [catalog.json](catalog.json)。接手维护和消费安装是两种不同任务。

## 2. 用户已经明确的目标

- 独立的新组件库，长期复用；目标新仓库为 [EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI)。旧 Desktop-UI-Kit 保持独立。
- 对外只有 **默认风格**、**液态玻璃风格** 两类。它们共用 `@ethengod/ui` 一个安装包和两套入口、样式。
- 默认基础组件采用 HeroUI、适当采用 shadcn/ui；动效应来源于实际采用的动效库；玻璃应继承用户原有实现。不能凭空再造一套相似外观就称为复用。
- 展示网页用于浏览组件效果、试交互、查看和复制代码。页面导航、搜索、卡片、浮层等应随选中风格统一。用户已否定工作台形式。
- 包含可供 AI 使用的真实目录、API、示例、来源和规则，减少未来项目中的 UI 重复工作。
- 用户多次反馈视觉质量不足，并明确举过关闭弹窗闪屏。此前技术修复不构成这次视觉验收通过。

## 3. 源码、GitHub 与线上版本

以下状态在本次交接时重新读取；三者不能混为一谈。

| 对象 | 已核实状态 | 接手含义 |
| --- | --- | --- |
| 整理前的最新源码基线 | `5ad953892ef2f01e4d9c1fd7224cfe23a167484c` | 从展厅源码版本库恢复，与线上版本 3 对应 |
| 本次交接源码 | 包含本文、问题清单、检查脚本和整理变更的提交 | 以当前 checkout 的 `git rev-parse HEAD` 或源码 ZIP 中的 Git 提交注释为准；无需从旧 GitHub 覆盖 |
| GitHub `EthenGod/Ethen-UI` 的 `main` | `ccca3290b7b0be93b82b7368459dca2c436ee494` | 仍为初次迁移版本，缺少后续双风格与浮层修改 |
| 当前线上展厅 | [ethen-ui-gallery.ethengod.chatgpt.site](https://ethen-ui-gallery.ethengod.chatgpt.site)，版本 3 | 源码为上述 `5ad9538…`；当前仅所有者可访问 |
| 本次整理后的发布处理 | 保存交接源码，不更新线上界面 | 现有演示保留用于对照；不能把线上下载当作本次交接包 |
| 原玻璃参考 | Desktop-UI-Kit `6e2c8a657069e7e8a73dc69a2fae6f25241def5b` | 只作固定来源，保留 GPL-3.0-only 和改编记录 |

本分支是本地交付提交 29d5e2cfa4827ab25da723063848b22d71f9392d 的审查快照。现有展厅的托管绑定文件仅随完整本地交接版保存。

GitHub 最新源码上传此前被自动审批拒绝，本次没有重试。交接文件不能声明 GitHub 已同步。以后获得该上传操作的明确授权后，先比较两端变更，再同步到新仓库；不要修改旧 Desktop-UI-Kit，也不要强制覆盖不明远端提交。

## 4. 当前实际能力

版本 `0.1.0`，ESM，React 19，`private: true`，尚未发布到公共 npm。所有精确依赖由 `package-lock.json` 固定。

| 入口 | 运行时导出数 | 主要实现 |
| --- | ---: | --- |
| `@ethengod/ui` | 44 | 31 个 HeroUI v3 重导出、自有字段/内容组合、Theme 与 hook |
| `@ethengod/ui/glass` | 11 | GlassTheme、GlassSurface、GlassSelection 与 8 个玻璃控件；全部标为 experimental |
| `@ethengod/ui/motion` | 7 | 动效偏好、自有入场，以及 Motion Primitives / Magic UI 的选定实现 |
| `@ethengod/ui/layout` | 3 | shadcn/ui Resizable 适配 |
| `@ethengod/ui/recipes` | 4 | 默认风格页面组合 |

**69 是运行时导出总数，包含主题、hook 和重导出，不是 69 个原创组件。** 当前展厅只有默认 12 个、玻璃 10 个展示条目。高级动效、分栏、页面组合仍保留在包里，但尚未完整纳入当前双风格展厅；也不存在与默认 recipes 对等的 Glass 页面组合。

默认使用 `Theme` + `styles.css`；玻璃使用 `GlassTheme` + `glass.css`。shadcn/ui 当前只采用了分栏，不是另一套基础控件核心。实际来源详见 [THIRD-PARTY.md](THIRD-PARTY.md)。

## 5. 从完整源码启动

源码交接 ZIP 包含锁文件、源码、测试、构建配置和文档。解压进入 `Ethen-UI/` 后执行：

```sh
npm ci
npm run verify
npm run dev
```

要求 Node.js `>=22.12.0`；本次使用 Node `24.22.3`、npm `11.19.1`。最低 Node 版本没有单独测试。开发服务默认端口为 `4173`，以终端实际输出地址为准。当前展厅是本地交互，没有后端、数据库或业务密钥要求。

| 命令 | 用途与前提 |
| --- | --- |
| `npm run typecheck` | 库、当前展厅与测试的类型检查 |
| `npm test` | jsdom 行为检查，不能验证玻璃材质和真实动画帧 |
| `npm run build` | 生成 `dist/` 组件包和 `out/` 展厅，包含下载与单文件产物 |
| `npm run check:catalog` | 构建后核对实际导出、目录与 registry |
| `npm run check:examples` | 构建后提取当前展厅与 README 示例，对公开 dist 声明做严格检查 |
| `npm run check:consumer` | 构建后真实打包、库外安装并验证默认/玻璃消费者，需要 npm 网络或缓存 |
| `npm run verify` | 类型、单测、构建、目录、示例、真实消费者；不包含浏览器验收 |
| `npm run test:browser` | 普通开发机运行 22 场景 Playwright 脚本，需要可用 Chromium；本次未执行 |

普通开发机首次运行自动浏览器脚本可使用项目已锁定的 Playwright 安装 Chromium，或设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`。受管理 Sites 环境按其 preview + CUA 流程，不运行此脚本自建的浏览器与服务器。本次交接整理没有启动新的浏览器验证。

三个产物用途不同：

- **源码 ZIP**：继续开发与交接，包含 `package-lock.json`。
- **npm `.tgz`**：消费项目安装；构建后 `npm pack` 生成，不能代替完整开发快照。
- **Site 部署归档**：网页构建输出；不能当成组件库源码包。

## 6. 本次整理做了什么

- 重新核对并记录 Site 源码、线上版本和 GitHub 的差异。
- 重写交接入口，新增问题与验收清单、下一位接手任务、长期维护约定。
- 从活动源码移除 5 个未被当前入口引用的旧工作台/多分类预览文件；`src/motion/`、`src/recipes/`、`src/layout/` 的公共能力保留。历史文件列表与恢复方式见下节。
- 修正 GlassButton 等待状态的目录说明，明确玻璃按所选 library 导入样式。
- 增加可重复执行的示例检查；修正浏览器回归脚本中匹配两个玻璃表面的选择器。
- 将历史浏览器记录绑定到原源码基线，并单列本次重新运行的工程检查。
- 完整源码归档排除依赖目录、构建输出、临时验证文件与 Git 内部配置。

这里没有把“整理”描述为新的视觉优化，也没有把未运行的浏览器脚本标为通过。

## 7. 旧预览代码与保留机制

活动入口现在只需 `preview/main.tsx`、`preview/shell/`、`preview/gallery/foundation.*`、`glass-collection.*` 及共享卡片/类型。以下旧演示已移出活动源码，可从整理前提交恢复：

- `preview/demo-sections.tsx`
- `preview/gallery/effects.tsx`、`preview/gallery/effects.css`
- `preview/gallery/recipes.tsx`、`preview/gallery/recipes.css`

在保留历史的源码仓库中使用 `git show 5ad953892ef2f01e4d9c1fd7224cfe23a167484c:<原路径>` 查看。它们代表已被替换的展示结构，不能直接当作当前设计标准重新挂回首页。

以下当前机制是需要保留的技术经验，详细原因见 [MAINTENANCE](docs/MAINTENANCE.md)：HeroUI Modal 配对退出时序；玻璃独立遮罩、镜片材质持续、等待真实动画完成与滚动锁；卡片材质背景不包围固定浮层；Inspector 与内部弹窗共用 Portal 容器；准确的主题作用域与减少动画清理。

## 8. 下一位开发者的起点

先跑通这一份源码并读问题清单，再与 HeroUI、实际采用的动效源码和固定版本 Desktop-UI-Kit 对照。优先做默认、玻璃各一组可检查的样板：按钮、输入、选择、卡片、弹窗/抽屉及相应页面外壳。说明直接采用、改编和自有部分，提供正常、交互、禁用/等待、错误、明暗与窄屏状态。

先让样板形成明确的视觉基准，再推广到其余组件；不要再次从整页大范围改样式开始。关闭闪屏、嵌套浮层、焦点和实际目标浏览器需要重新验证。只有工程验证和用户视觉认可都满足后，才能称作可长期使用的版本。
