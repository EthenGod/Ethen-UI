# 历史交互验证记录

> 对应源码 `5ad953892ef2f01e4d9c1fd7224cfe23a167484c`，线上版本 3。以下为上一轮提交的总结，原始临时观测页、截图和完整运行日志未随源码保存。本次交接没有重新运行这些浏览器检查；用户随后否定视觉结果。当前复验见根目录 [VALIDATION.md](../../VALIDATION.md)。

# v0.1.0 交互修复与整页风格验证

验证日期：2026-11-30（Asia/Hong_Kong）。本轮重点是关闭闪屏、浮层与焦点生命周期，以及展示页面与所选组件库的统一。这里仅记录本轮实际执行项，不沿用旧版浏览器结果。

## 修复依据

- 默认 Modal 原先只把内容退出覆盖为 200ms，HeroUI 遮罩仍为 100ms。上游等待后代结束，而遮罩 fill-mode 为 none，先结束会回到 opacity=1。本轮恢复 HeroUI 3.2.8 成套的 Modal 时序，不单独延长一层。
- 玻璃不再在弹窗打开时临时铺设整页壁纸。背景始终存在；遮罩单独淡出，镜片保持 opacity=1，使用 React Aria 的 onEnter/onExit Promise 等待真实动画完成，再卸载并释放滚动锁。
- 展示卡片的真实 GlassSurface 是内容的兄弟背景层，避免把内层 Portal 限制在卡片堆叠上下文。
- 详情窗口和内部示例弹窗共用根部的同一玻璃 Portal 容器。既避开外层窗口的 transform/backdrop-filter，也避免空置的兄弟容器被外层 Modal 提前置为 inert。没有手动清除 inert 或给整个容器添加 top-layer 标记。
- 详情窗口使用增强选择器覆盖组件默认宽度，桌面为 840px；窄屏保留 12px 间距。

对照源码：已安装 HeroUI 的 modal.css、use-overlay-exit-hold.js；React Aria 的 Modal.mjs、animation.mjs、ariaHideOutside.mjs 与 useModalOverlay.mjs。公开说明见 [HeroUI Modal](https://heroui.com/en/docs/react/components/modal)、[React Aria 动画](https://react-aria.adobe.com/styling#motion) 和 [PortalProvider](https://react-aria.adobe.com/PortalProvider)。玻璃的固定原库来源及适配说明见 src/glass/SOURCES.md。

## 构建与组件检查

| 检查 | 本轮实际结果 |
| --- | --- |
| TypeScript | npm run typecheck 通过 |
| 行为测试 | 7 个文件、45 项通过 |
| 玻璃生命周期新增覆盖 | 外部触发与焦点返回、pending 动画、下一帧才曝光的动画、两层分别结束、退出中重开、拥有者卸载及滚动锁清理 |
| 正式构建 | Sites build-site helper 执行完整 build，通过；5 个 ESM 入口、类型声明、两套 CSS、正常展厅和单文件展厅 |
| Catalog / Registry | 69 个运行时导出与目录一致，2 个 registry 条目有效 |
| 实际安装 | 使用真实 npm tar 安装到库外，通过类型、生产构建、目录 CLI 与文件完整性检查 |
| 独立玻璃消费 | 仅导入 glass + glass.css，包含新增受控 GlassDialog API，类型和生产构建通过 |
| 模块边界 | 默认消费者 306 个有效模块，无 Motion、玻璃运行时或 react-resizable-panels |
| 代码示例 | 12 个默认示例、10 个玻璃示例及 README 两段，共 24 个 TSX 对 dist 声明检查，零诊断 |
| 自动浏览器脚本 | 22 项场景，node --check 通过；受管理环境未执行该 Playwright 脚本 |
| 依赖 | package.json 与 package-lock.json 无改动，没有新增依赖 |

45 项是实际执行的组件测试数；22 项是已准备但未运行的浏览器脚本场景，不能混算。69 个导出包括主题与辅助项；展厅仍是默认 12 项、玻璃 10 项。

## 真实浏览器检查

使用受管理 Chromium 与 CUA，先开发预览，再通过受支持的静态预览检查 out 的正式构建。生产页实际加载 assets/index-CYkuDAA8.js。

### 退出帧

临时同源观测页通过 requestAnimationFrame 读取真实 DOM 的 opacity、滤镜、位置、宽度、滚动位置与挂载状态。浏览器交互通过 CUA 执行，没有通过观测脚本修改应用状态。

- 默认弹窗修复前实测遮罩 duration=0.1s、内容=0.2s；修复后均为 0.1s。
- 正式版本默认退出采到 7 个仍挂载的帧：遮罩 opacity 为 1、1、1、0.559326、0.315071、0.160617、0.0657101，随后两层卸载，没有观测到透明度回升。页面宽 1348px、x=0、scrollY=829 全程不变。
- 开发版浅色玻璃弹窗与深色抽屉分别采到 6、7 个退出挂载帧，镜片 opacity 始终为 1，原 SVG 折射 filter 保持相同 ID；所有挂载帧 html overflow=hidden，卸载后恢复。页面位置与宽度不变。
- 正式版本 320px 玻璃代码窗口与抽屉各采到 4 个退出挂载帧，镜片 opacity 始终为 1，均最终卸载；页面宽 305px 不变。
- 调试浏览器有间歇性的帧调度停顿，因此这些记录用于验证已采样状态、材质连续性和真实卸载，不作为 60fps 或 GPU 性能报告。

### 浮层、主题与交互

- 默认风格的页面操作使用真实 HeroUI 控件；玻璃导航、搜索、开关、卡片、详情和接入指南使用实际 Glass 组件。整页只有一个持续存在的玻璃背景。
- 开发版与正式版均验证嵌套弹窗：外层 Inspector 宽 840px，内外遮罩都是完整 1348×936 视口；host inert=false，打开内层时外层 overlay inert=true、内层为 false。
- 内层 Tab 可正常聚焦。第一次 Esc 只关闭内层，焦点返回“新建项目”；第二次 Esc 关闭 Inspector，焦点返回“放大 GlassDialog 预览”。默认代码详情关闭后，焦点返回“查看 Button 代码”。
- 玻璃接入指南复制操作实际写入剪贴板，读取内容为当前 GlassTheme/GlassButton 示例。
- 生产玻璃搜索“滑块”显示 1 张卡片，清空后恢复 10 张，焦点留在 search input。
- 生产减少动态开关传播到全部 12 个 GlassTheme（页面、演示与共享浮层主题），可选滤镜节点为 0；再次关闭开关后恢复正常展示。
- 深色玻璃抽屉有真实 SVG 折射，桌面宽 480px，上下各留 16px，圆角 16px。

### 窄屏

| 同源 iframe 宽度 | 默认页面 clientWidth / scrollWidth | 玻璃页面 clientWidth / scrollWidth |
| --- | --- | --- |
| 390px | 375 / 375 | 375 / 375 |
| 320px | 305 / 305 | 305 / 305 |

两套均为单列。320px 玻璃代码窗口宽 281px，左右为 12px / 293px，代码自身横向滚动，关闭与复制按钮可见。320px 抽屉为 x=8、width=289、top=8、bottom=886（894px 高视口），圆角 16px，clientWidth/scrollWidth 同为 287px。

最近错误日志样本仅出现浏览器扩展 metadata 错误，未见应用错误；该观察不是完整网络与控制台采集。

## 离线与下载

正常展厅保留玻璃懒加载，首次切换用稳定 Suspense 与 startTransition 保留当前完整页面，避免出现整页加载空白。单文件构建完整内联 1 个 JS bundle 和 1 份样式，无外部模块或样式引用；本轮未验证 file://。

接入项目中的 tar、README、AI 接入规范与组件目录由当前构建生成。正式发布前移除临时观测页面，验证辅助文件不进入源码提交或部署输出。

## 验证边界与复现

本轮实际浏览器为 Chromium。窄屏 iframe 不等同真实触屏设备；Safari/Firefox、Electron/Tauri、Next.js SSR 与完整屏幕阅读器矩阵未测试。pending/WebKit 路径有组件模拟测试，但不能当成 Safari 实机通过。

玻璃保持 experimental；不支持增强能力时保留原 CSS/原生控件回退。演示数据为本地交互，业务项目仍需接入自己的数据。展厅包含全部基础演示，主 JS 仍超过 500kB 构建提示；默认组件消费者的模块边界已单独验证。

本地复现：npm ci，然后 npm run verify。具有浏览器环境时再运行 npm run test:browser（需已有或安装 Chromium）。受管理 Sites 环境使用 sites-preview 与 CUA，不运行脚本自建的浏览器或服务器。
