# 阅读排版与组件库复验

本地分支 `work/gallery-controls` 从交付版本 `dcb049c3b0afe21758f2195ec7df5848105a1833` 继续。默认、液态玻璃两套展厅的首屏均可输入文档标题、调整字号、打开阅读弹窗和版面抽屉。抽屉中的排版稿即时显示草稿，取消丢弃草稿，应用后更新主页面。切换风格保留标题、字号和已应用的排版。

## 可操作入口

在本机预览打开 `/#default`、`/#glass`，或双击构建产物 `out/Ethen-UI-Preview.html`。先清空标题，再改回任意文字；用空格打开字号选择器，方向键或 End 移动，Enter 确认。进入版面设置切换图注，分别试取消和应用。Esc 与关闭按钮会把焦点还给对应入口。

## 实现与来源

| 来源 | 这次实际使用的部分 |
| --- | --- |
| [HeroUI Select](https://heroui.com/en/docs/react/components/select)、[Modal](https://heroui.com/en/docs/react/components/modal)、[Drawer](https://heroui.com/en/docs/react/components/drawer) | 读取锁定的 3.2.8 组件、样式和退出等待代码。默认选择器按触发器起始边定位；新增的 DialogPanel 组合两种真实浮层。焦点约束、键盘处理、Portal 和关闭逻辑仍由 HeroUI / React Aria 所有。 |
| [shadcn/ui Field 源码](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/new-york-v4/ui/field.tsx) | FieldGroup 组合上游 FieldSet、FieldLegend、FieldGroup 的 DOM 层次与 slot，使用原生 fieldset 禁用和分组。MIT 声明在 docs/licenses。 |
| [Animate UI Copy](https://github.com/imskyleen/animate-ui/blob/9873c628afdcdb030e74dc2930774a2aa473bd39/apps/v1/apps/www/components/buttons/copy.tsx)、[Motion Primitives](https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/components/core/transition-panel.tsx) | 对照 Copy 的按压及状态替换实现。随库分发的状态过渡采用已接入的 MIT Motion Primitives。普通模式下在操作后加载；减少动效时首屏直接显示新状态。 |
| [Desktop UI Kit 固定版本](https://github.com/EthenGod/Desktop-UI-Kit/tree/6e2c8a657069e7e8a73dc69a2fae6f25241def5b) | 对照本机同一提交的 fields、button、overlays 和材质代码。原运行时、表面样式和主题三份文件，扣除本库的来源注释、行尾及末尾空白后相同，对应上游 blob 为 `796c54e`、`c5e8bf3`、`465a966`。GlassSelect 保留原生菜单及独立镜片。顶栏使用 GlassSurface，与外部浮层共用一个光学运行时。 |

## 进入中途关闭

原有测试会等入场稳定，再检查退出。本轮增加在进入中途触发真实关闭控件的检查。修复前，本机曾测到默认弹窗从 0.086 跳到 1，玻璃弹窗从 0.191 跳到 1，玻璃抽屉从 0.066 跳到 1。该值为遮罩计算透明度，1 表示该遮罩自己的最大强度。默认抽屉原有的透明度过渡可直接反向。

现代浏览器中默认 Modal 维持上游遮罩与面板配对的 100ms 退出。React Aria 移除进入标记时启动 CSS 过渡，反向操作从当时的呈现值开始。玻璃保留原镜片、变换方向和独立遮罩，等待面板与遮罩的原生动画或过渡结束。每次程序化复现都先通过实际按钮进入，然后在浏览器逐帧采到部分透明时调用关闭按钮。常规关闭、物理点击重开和退出中再次触发受控入口另有独立用例。

在 390px 窗口输入标题、立即打开默认弹窗并按 Esc，还会遇到更早的情况。React Aria 等待键盘布局时会隐藏浮层。此时容器的缩放过渡被取消，透明浮层可能滞留并占住焦点。现在容器只淡入淡出，缩放交由可见的对话框承载。新增检查在浮层刚挂载时向实际焦点发送 Escape，在两个风格中分别核对弹窗、抽屉的卸载和焦点归还。

## 执行环境和证据

Windows、Chrome 158.0.8127.89、Node 24.22.1、npm 11.19.1。使用锁文件及本机 npm 缓存执行真实打包、库外安装和生产构建。生产浏览器脚本通过本机 Chrome 默认图形配置运行；剪贴板回归使用隔离的页内对象。

| 范围 | 核对内容 |
| --- | --- |
| 工程与实际消费 | `npm run verify` 包括类型、50 项单测、完整构建、71 个公开运行时导出、2 个 registry、26 段示例和库外 tar 安装。普通入口的消费者构建渲染 306 个模块，通过可选运行时隔离检查。 |
| 真实展厅 | `npm run test:browser` 覆盖原展厅、影集样板及新增阅读首屏。包含 320px、390px、深浅色、键盘下拉和焦点、减少动效、离线文件、退出中断和快速重开。 |
| 帧与文件 | `artifacts/browser-check.json` 记录每项结果、各层的退出采样和入场中断的最大回升。两套 `reading-*-desktop.png`、`reading-*-320.png`、`reading-*-390-sheet.png` 对应桌面首屏、窄窗和深色抽屉。 |

### 本机交付结果

2026-11-30 在 `Documents/ChatGPT/Ethen-UI` 的功能提交 `de321d4d115323d177871965f40c5c5099444f4e` 上完成复验。`npm run verify` 通过，Chrome 的 44 个场景全部通过。报告中的页面异常、控制台错误、失败请求均为 0。

| 入场中途触发关闭 | 关闭时遮罩透明度 | 后续采样相对该值的最大回升 |
| --- | ---: | ---: |
| 默认弹窗 | 0.420 | 0 |
| 默认抽屉 | 0.390 | 0 |
| 玻璃弹窗 | 0.437 | 0 |
| 玻璃抽屉 | 0.454 | 0 |

本机静态服务的首屏脚本响应体合计为默认 713,198 字节、玻璃 767,547 字节，按浏览器 Resource Timing 的 `encodedBodySize` 汇总。两套首屏都在操作后加载状态过渡。另从 `http://127.0.0.1:4184/` 和双击用的单文件分别测试两种风格，四次均可改标题、开关弹窗和抽屉，焦点均能归还，没有外部网络请求。服务返回的 HTML、入口 JavaScript 和 CSS 已与交付目录逐字节比对。

这些验收来自本机 Chrome 的交互、DOM 和计算样式采样。Safari、移动 WebView、真实触屏和强制软件渲染的帧表现仍待相应设备核对。视觉取舍留给 Ethen 实际预览。
