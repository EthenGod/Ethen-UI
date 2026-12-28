# 玻璃材质来源

这部分直接保留 Desktop-UI-Kit 的材质实现，许可证为 GPL-3.0-only。

- 仓库：https://github.com/EthenGod/Desktop-UI-Kit
- 固定提交：`6e2c8a657069e7e8a73dc69a2fae6f25241def5b`
- `glass-runtime.js` 源自 `src/components/glass-runtime.js`，上游 blob 为 `796c54e3dcf489f83b1e047b8e8cfd70a8c78697`。沿用曲面折射纹理、按压弹簧、橡皮筋位移和回弹。这里适配了大表面的反射光和按压命中范围。可编辑输入、浮层内容和展厅外壳保留原生选字、点击和滚动。容纳固定浮层的内容区单独移动装饰镜片。悬浮标题栏将浮层挂在外部，拖动空白处时，整栏带着内容与镜片一起移动。拖动标题栏内已配对的链接或按钮时，由外框接管这次形变，材质、文字、控件和选中镜片共享外框的位移、双轴拉伸与回弹。指针越过拖动阈值后由外框捕获，取消松手时的点击。减少动画时只判定手势，保留轻触、键盘激活和纵向滚动。
- `glass-runtime.d.ts`：源自原声明，增加内部输入模式参数，原 blob `c1e3921d2470208eebfd6460a91d5af8631f6c9f`。
- `glass-surface.css`：保留原 `src/components/glass-surface.css`，blob `c5e8bf3d447ebc20b3588a5b73557befa7f6b155`。实际构建用 `material.css`，增加独立根选择器作用域、React Aria 的 pending 状态映射与下拉镜片的重置样式兼容，不重新设计材质。
- `upstream-theme.css`：保留原 `src/theme.css`，blob `465a966bed9bec0a7f76e6c727d987162ef3b3c1`。实际构建用 `theme.css`，去除无关主题与全局根规则，保留原玻璃 token 值。
- `theme.css`、`material.css` 与 `adapters.css` 在现有主题边界内按类名、标签拆分匹配范围较大的选择器。保留原优先级、输入区选字、颜色与折射参数，避免浮层开合时逐个检查无关后代。
- 构建入口 `collection.css` 使用当前分段按钮、滑块、滚动区和提示浮层的结构。已去掉旧输入结构、折叠区和面板等未接入的样式，原始对照文件不参与构建。复核时保留 `GlassSelection` 支持的 `.dk-tab-list` 和无特效、强制配色分支。
- `glass.tsx`：移植原 `src/theme.tsx` 与 `src/components/glass-surface.tsx`。独立导出 GlassTheme、GlassSurface、GlassSelection，增加 effects 开关，并响应 Ethen UI 的减少动画设置。
- 玻璃光学运行时沿用原控件的材质 DOM。浮层中的滚动区域沿用 Desktop UI Kit 配套的 Base UI ScrollArea。出处与许可见 [THIRD-PARTY.md](../../THIRD-PARTY.md)。

调色板来自原库锁定的 `@radix-ui/colors@3.0.0`（MIT）：

- 分发包：https://registry.npmjs.org/@radix-ui/colors/-/colors-3.0.0.tgz
- npm tarball SHA-1：`e8a591a303c44e503bd1212cacf40a09511165e0`
- 使用 gray、slate、blue 的明暗 CSS，保留原 sRGB 和 Display-P3 色值，只将选择器限制在 `.eu-glass-theme`。
- 完整声明：`RADIX-COLORS-LICENSE.txt`。

`glass-media.js` 也从上述 GPL-3.0-only 运行时拆出。同一文档内的主题共用偏好查询，按压时同步读取与变更监听各自独立，避免丢失切换反馈。监听随各主题卸载释放。

`pointer-moves.js` 负责同文档多主题的指针移动分发。捕获阶段统一判定拖动中断和菜单命中，冒泡阶段分发光照，各主题保留独立接触与回弹状态。它、`glass-raster.js` 和 `normal-maps.js` 从上述 GPL-3.0-only 运行时拆出。栅格模块按需计算一次与文档无关的 513 点折射曲线，不持有画布或文档。`normal-maps.js`在同一文档内跨 GlassTheme 复用光学参数与几何尺寸一致的法线图，保留独立的 SVG 滤镜、按压状态和引用释放。菜单触发器和玻璃运行时共用 `src/lib/pointer-boundary.ts` 的命中区。布局移动时由 `src/lib/observe-position.ts` 通知按压结束，保留指针重新进入时的拖动交接。九片共用一个临时画布，逐片从同一份像素数据写入，保留原分辨率。阅读展示框以同一宿主移动装饰镜片与内容。中心玻璃浮层分别调整文字与材质的出入进度。

仅显式导入 glass 入口时加载运行时；仅导入 glass.css 时加载材质样式。无法判读减少透明度媒体特性时使用现有不透明回退，运行时跳过没有使用方的光学图。CSS 降级为普通半透明/不透明表面；曲面折射取决于浏览器的 SVG backdrop-filter 支持。强制颜色、高对比度和减少透明度沿用原始回退。带装饰的搜索框把镜片、输入和图标交给同一材质弹簧，直接按清空键仍能独立响应。减少动画时停用输入动效。

## 完整玻璃控件

`controls.tsx` 迁移原库 `fields.tsx` 和 `segmented-control.tsx` 的原生表单、键盘和单层选中逻辑。按钮、开关、弹窗与提示使用已有 React Aria 处理输入、焦点和浮层，再适配原材质 DOM。保留 GPL-3.0-only 声明。

- GlassField：原生 input，标签、说明和错误关联保留。原库输入框为不透明背景；本次在 `adapters.css` 补充 32% 着色填充、4px 背景模糊和内圈高光，使文字输入与整套玻璃控件一致。该扩展仅使用 CSS 材质，不为 input 添加物理折射 runtime，不拦截文本编辑；高对比度、强制颜色或减少透明度时保留原不透明回退。聚焦时在原有投影外叠加柔光，保留细边与内高光。错误和高对比模式分别使用主题错误色和可辨的实线轮廓。
- GlassSelect 使用原生 select。支持 base-select 时，菜单的镜片与外框独立，已选项使用着色和字重，键盘移动焦点保留独立描边。结构镜片与尺寸层默认通过 inline display:none 隐藏，材质分支用 display:block!important 显示，避免 Tailwind preflight 的分层 [hidden] !important 规则隐藏镜片。尺寸层仍 visibility:hidden，两个结构层保持 aria-hidden。可定制选单在浏览器顶层同步过渡文字、着色、阴影和折射输出。系统接管的菜单使用平台原生外观。
- GlassSegmented：原玻璃分支的 roving focus、方向键和 Home/End，禁用项跳过；一块 GlassSelection 连续移动。
- GlassSlider：`slider.tsx` 来自原 `glass-range.tsx`，blob `a77ce147cfe1d0402f9f76c0c627240ee5326069`。保留 42×28 拇指、速度形变、方向与小数步长处理，补充应用减少动画响应。指针拖动时仅已填轨道略微滞后，键盘与减少动效立即跟随。已填轨道在原裁剪层内平移，圆头半径保持固定，强制颜色用系统色区分填充和余轨。
- GlassButton / GlassSwitch：原 `button.css` / `switch.css` 的尺寸和状态，行为由 React Aria 提供。
- GlassButton 的轻量款沿用原玻璃菜单项与描边按钮的 `--dk-glass-hover-fill`，浅色采用 8% 辅助文字色，深色采用 10%。三种按钮均响应 React Aria 的 `data-hovered` 与 `data-pressed`，使触屏松手能清除悬停，键盘按住空格也有反馈。轻量款仍透出所在表面，主要与描边款保留独立镜片。
- GlassDialog / GlassTooltip：保留原浮层材质、圆角和抽屉四边间距，适配 React Aria 的进入退出属性。镜片层始终 opacity=1，遮罩单独淡入，避免过渡期间丢失折射。GlassDialog 的 trigger 可省略，直接接收 open/onOpenChange；className 设置在实际材质 Modal 上，hideFooter 与 closeButtonLabel 用于详情或指南等受控浮层。
- GlassTheme：独立处理系统明暗和减少动画，通过自身 PortalProvider 保留弹层主题和运行时归属。effects=false 只保留 CSS 材质。

`controls.css` 保留原按钮、字段、开关、分段、滑块和浮层基础规则，限制在玻璃作用域。`adapters.css` 对接 React Aria 状态和动画，不覆盖原折射算法。指针光晕、裁剪光斑与按压扩散取自 Ethen UI 的 `2c5418318f3298ba164665c6b1ac87a94dd6964b`。按主题明暗和像素比生成纹理，移动指针时复用画布。表面曲率、折射、按压弹簧与独立浮层继续使用原材质实现。

## 浮层动画生命周期

`overlay-lifecycle.ts` 使用 React Aria Components 1.22.1 的公开 onEnter/onExit Promise 接口。核对的已安装实现为 `react-aria-components/dist/private/Modal.mjs` 与 `react-aria@3.53.1/dist/private/utils/animation.mjs`：上游分别检测 ModalOverlay 与 Modal 的 running 动画，不能依靠它发现尚为 pending 的 WebKit 动画或任意后代节点。

`src/lib/overlay-input.tsx` 内的 `useDialogEntryEscape` 适配虚拟焦点延迟。核对 `react-aria/dist/private/interactions/focusSafely.mjs` 与 `react-aria/dist/private/dialog/useDialog.mjs` 后，保留上游的聚焦时机。只在焦点尚未进入弹窗时处理落在原控制项或正文上的 Escape，首次聚焦或卸载即清除监听。上层原生模态窗即使失焦，仍由浏览器接收落在正文上的 Escape。

本层参考已采用的 `@heroui/react@3.2.8/dist/utils/use-overlay-exit-hold.js` 的原生动画等待策略。遮罩为独立 aria-hidden 节点，等待范围仅包括它和实际玻璃 Modal；同时接受 pending 状态，若浏览器下一帧才提供动画对象，则等待下一帧与实际结束信号。两层都完成后才释放退出 Promise，使用原生 finished Promise 与 React Aria 自身的同步卸载；CSS fill-mode 保持 both，不给镜片加 opacity=0。重新打开或卸载时释放旧等待与监听。

Portal 实际挂载期间另外持有公开 usePreventScroll 的计数锁，因为上游 useModalOverlay 在 open=false 时就解除自己的滚动锁。这样页面与背景在最后一帧材质退出前保持稳定。抽屉适配还明确覆盖原 Base UI 规则的 transform transition，避免与 React Aria 的 keyframe 叠加；原始材质和四边留空规则不变。

本轮在本机 Desktop UI Kit 的相同修订对照了原生选择器、按钮、菜单镜片和浮层实现。GlassSelect 沿用上游 picker、option 和两层 hr，增加说明、错误与原生 ref；GlassButton 通过 React Aria 的 DOM 渲染接口保留原按钮的等待状态。GlassDialog 可显式接收主题内的 portalContainer，材质层和开关协议由原有实现负责。

在支持现代过渡的浏览器，遮罩与面板从当前透明度或位置向目标过渡，关闭中断入场时也能连续。镜片自身透明度为 1。退出等待监听所拥有两层的 CSS transition 或动画，保留下一帧探测和清理机制。早期浏览器使用既有关键帧。

## 表单、标签页与反馈

`fields.tsx` 在原生 textarea 和 checkbox 上关联标签、说明与错误。独立复选框沿用表格的勾选样式、笔画和动效，半选时绘制横线。`tabs.tsx` 和 `popover.tsx` 使用项目已安装的 React Aria Components 管理选项、焦点与内容。标签页接入原来的 `.dk-tab-list` 和 `GlassSelection`。材质运行时识别 `role="tab"` 和多行字段。交互浮层复用菜单、日历的独立镜片。

`toast.tsx` 使用 `GlassButton`、`GlassSurface` 和共享的 `toast-host.tsx`。队列、计时和键盘访问使用已安装的 Base UI Toast。横向轻扫和纵向回弹分别由本库的 `toast-swipe.ts` 和 `toast-scroll.ts` 处理。两套滚动入口来自[同一份 ScrollArea](../../THIRD-PARTY.md)。本轮沿用上述上游修订和许可证。

## 作用域与级联

新增的材质根前缀使用 `:where(.eu-glass-theme)`，不增加原 `.dk-*` 选择器的优先级。否则基础不透明背景会压住 `@scope` 内的透明材质，基础 position 也会压住使用者的定位类。调色板选择器同样使用 `:where()`；主题 token 选择器已为零优先级。`@scope` 的根选择器不计入内部规则优先级。明确的减少动画规则保留必要的强制覆盖。

## 指针光照画布

`glass-runtime.js` 保留原光照函数与像素采样。Ethen UI 将鼠标环境光与按压光分开按需生成，同文档中明暗和像素比一致时，从仍挂载的同类画布复制对应纹理。只有鼠标需要显示环境光时才生成较大的纹理，键盘和触控仍保留按压光。主题卸载后释放该画布的复用记录。仅复用生成的光照像素，底图和控件内容仍按每个表面独立绘制。通知横向触控期间，顶层光斑完全淡出后停止定位，保留局部折射和中断恢复。

Ethen UI 在 `glass-runtime.js` 中让光学表面、开关光罩和按压清理共用同一组子树变动记录。`surface-changes.js` 省略同一表体内同一行相邻的一次移除与插入，忽略计数器内部字形和临时换行镜像的编辑。计数器本身、跨表移动、行内增删与材质变更仍会更新。`switch-wash.js` 随有效开关注册和释放光罩观察器。

## 大表面的边缘折射

每个镜片在运行时保存最近应用的宽、高、边缘外扩和圆角尺寸。只改变宽度时，沿用九片纹理中不受影响的行坐标。短轴改变了切片尺寸时，两轴都重新定位。未改动位移曲线或采样算法。

阅读面板、卡片和悬浮标题栏使用上游的九片法线纹理。原工具栏的反射光曲线在大片浅色或蓝色背景上形成明显的亮边。这里沿用上游玻璃按钮的反射响应，RGB 指数为 2，反射光的 alpha 系数为 0.07。光色仍取自折射后的局部背景，再以法线遮罩限制在边缘。曲面位移、九片拉伸和 CSS 降级仍使用原实现。

## 骨架占位

`GlassSkeleton` 的扫光以 Desktop UI Kit 的软化亮带和配色为参考，本库使用独立的玻璃主题令牌、静态回退和单个装饰元素。展厅使用 180ms 视觉提示门槛，封面解码开始时立即预留空间，解码成功或失败后立即更新。默认组件直接使用已安装的 HeroUI Skeleton。

- [Desktop UI Kit 软扫光变更](https://github.com/EthenGod/Desktop-UI-Kit/commit/ad662b445c58705bdf6d81d7d7a0c8b97ac27f9c)
