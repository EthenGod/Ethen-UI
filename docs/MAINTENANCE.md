# 长期维护约定

页面滚动条在尺寸或滚动锁变化时读取文档范围和标题几何。滚动直接用原生位置更新拇指；主、次滑块共享的活动层仅改变透明度，跨轴让位仍与二级内容同步。内层只在接近既有 128 CSS px 揭示门槛时读取滚动范围，退出帧保留最后有效几何。浅色默认主滑块和次级滑块共享两档中性单色。玻璃开关的轨道和拇指常态为短胶囊；拇指长按后由柔雾转为清透，并等比放大。选中状态变化时，移动的拇指继续保持清透目标，之后在同一层恢复柔雾。轨道使用透色模糊，不进入全局物理或光效跟踪。横向拖动经过方向与距离判定后才取得指针；放开时按逻辑方向选择一侧，只有实际状态改变才激活原生复选输入。原生开关由 React Aria 负责，失焦或指针离开视口时结束现有指针会话。交互重点参考 Apple 在 UIKit 对开关拇指的展示。[WWDC25 Controls](https://developer.apple.com/videos/play/wwdc2025/284/?time=1044)

展厅的窗口尺寸仍由 CSS 控制。仅在真实列数或阅读、影集、导航排版切换时，对可见共享元素做可取消的短位移。仅在断点前后 36 CSS px 取样，宽度事件合到一帧。改变高度、远离断点或直接跳过未取样区间时由 CSS 即时布局。拖动、文字选区、活动浮层和减少动画不加位移。玻璃标题栏的分段导航保留镜片自身的布局更新，避免移动整块嵌套折射区域。窗口变化会结束在旧视口取帧的主题揭示。

多个现有骨架可在容器上设 `data-eu-skeleton-sweep` 与可见加载时的 `data-eu-skeleton-active`；各骨架标记 `data-eu-skeleton-part`。用 CSS `--eu-skeleton-offset` 标记其相对于容器左缘的实际偏移，容器宽度定义同一个扫光坐标系。单独使用的骨架保持自身动画。停止加载后去掉 active，保留内容的淡入淡出。

本文件记录组件库的实现边界和维护契约。交接状态、源码版本与下一步工作见 [HANDOFF.md](../HANDOFF.md)，实际验证及其限制见 [VALIDATION.md](../VALIDATION.md)。这里的实现说明不等于视觉验收通过。

## 两套风格与公开入口

默认输入框保持原边框尺寸，聚焦时用紧贴边缘的 1px 外影加宽，错误状态沿用字段错误色。玻璃输入的形变须允许原生选字，滑块和可滚动内容保留原生手势。菜单镜片与外框分别接受拖动。大玻璃表面和控件共用按钮的反射响应，九片法线与位移随实际尺寸保留。[九处实测与回放方法](verification/gallery-annotations.md)

默认状态徽标和提示图标共用各语义色的前景色。禁用选择控件只淡化指示器，标签使用次要文字色。玻璃表单以 14px 标签、12px 说明区分层级。两套弹窗和抽屉的关闭按钮对齐标题首行，28px 的圆角可见面居于至少 44×44px 的命中区内。窄窗用中文和无断点长串复核标题换行及边缘点按。

展厅和影集的文档滚动条随内容溢出显示，根元素继续负责滚动、历史恢复和浮层锁滚。增强轨道按当前可见标题栏底边定位，复用 Desktop UI Kit 的轨道、拇指和活动时的换色与进退时序。玻璃增强轨道与占位槽透出同一张全宽壁纸，拇指的可见宽度与拖动命中区各自保留。锁滚时保留页面留宽。系统强制颜色和页面双轴溢出时保留原生滚动条。经典浏览器的原生槽在文档绘图区以外，只能显示画布底色。次级对话框、代码与选单使用活动时显现的滚动条，原生玻璃选单通过浏览器的 picker 接口适配。实测包括内外层独立滚动、拖动后释放及焦点返回。[来源和版本](../THIRD-PARTY.md)

展厅换色从主题按钮处连续展开，卡片、壁纸和已打开的浮层共用同一次过渡。再次切换可从当前帧折返；其他输入应立即操作真实控件。减少动效、强制配色和不支持过渡的浏览器直接采用目标外观。多个 Theme 共享系统偏好订阅。

阅读展示框和每张组件卡各有独立的移动宿主。卡片的镜片、标题、演示区和页脚随同一外框形变。编辑、选字、滑块及原生滚动保留自己的手势。卡内固定浮层挂在当前场景的稳定宿主，可以覆盖视口并归还焦点。同一 GlassTheme 可复用尺寸和光学参数相同的法线图，独立实例保留自己的滤镜和按压状态。最后一个使用者卸载时释放该图。

卡片的手写片段统一标为「最小用法」。提供表单源码时，从运行中的同一个组件生成包导入版本，并测试查看、复制和关键操作。

对外仅有 `default` 默认风格与 `glass` 液态玻璃风格，两套共用 `@ethengod/ui` 安装包。`motion`、`layout`、`recipes` 是按需技术入口，不是第三类视觉风格。

| 入口 | 作用 | 样式与边界 |
| --- | --- | --- |
| `@ethengod/ui` | Theme、HeroUI 基础控件、自有字段与内容组合 | `styles.css`；普通入口不引入玻璃、Motion 或分栏运行时 |
| `@ethengod/ui/glass` | GlassTheme、玻璃控件、材质与浮层 | 独立 `glass.css`；无需默认 Theme 或 styles.css |
| `@ethengod/ui/motion` | 动效偏好、入场、内容过渡、数字与装饰效果 | 使用 styles.css；不改变区域选定的视觉风格 |
| `@ethengod/ui/layout` | 可调整分栏 | 使用 styles.css；按 react-resizable-panels v4 API 接入 |
| `@ethengod/ui/recipes` | AppShell、SettingsPage、DataListPage、DetailDrawer | 默认风格页面组合；没有对应的完整 Glass 版本 |

公开导出与 props 以源码、构建后类型和 `catalog.json` 为准。目录数量包含主题、hook、上游重导出与组合，不能等同于独立原创组件数量。依赖安装体积与消费者实际加载的运行时代码是不同指标；入口隔离必须用真实安装包和消费者生产构建验证。

## 实际来源与许可

| 来源 | 实际采用范围 | 固定版本或提交 | 本地依据 |
| --- | --- | --- | --- |
| HeroUI | 默认库的 31 个基础组件与样式，保留 v3 复合 API | `@heroui/react` / `@heroui/styles` 3.2.8 | `src/components/index.ts`、`docs/licenses/HeroUI-Apache-2.0.txt` |
| shadcn/ui | FieldGroup 的 fieldset/legend 结构，以及基于 react-resizable-panels 4.27.0 的 ResizablePanelGroup、ResizablePanel、ResizableHandle | `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` | `src/layout/index.tsx`、`docs/licenses/shadcn-MIT.txt` |
| Motion Primitives | AnimatedNumber 与 transition-panel → ContentTransition | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | `src/motion/SOURCES.md`、`src/motion/licenses/motion-primitives.txt` |
| Magic UI 免费仓库 | BorderBeam | `1278d872938a718a27fd026da314f3c0f48d85e6` | `src/motion/SOURCES.md`、`src/motion/licenses/magic-ui.txt` |
| EthenGod / Desktop-UI-Kit | 玻璃材质、运行时、主题、单块选中层、输入与浮层结构；行为适配 React Aria | `6e2c8a657069e7e8a73dc69a2fae6f25241def5b` | `src/glass/SOURCES.md`、根 `LICENSE` |
| Radix Colors | 原玻璃材质使用的 gray、slate、blue 明暗色值 | 3.0.0 | `src/glass/RADIX-COLORS-LICENSE.txt` |
| Ethen UI 自有组合 | Theme、字段和内容组合、页面 recipes、MotionProvider、Reveal、StaggerList，以及展厅集成 | 随本库源码版本维护 | 对应 `src/` 文件、根 `LICENSE` |

精确依赖以 `package.json` 与 `package-lock.json` 为准。Motion 提供动画运行时；React Aria 支持默认上游语义、两套主题的 Portal，以及玻璃按钮、开关和浮层适配。shadcn/ui 并非本库另一套基础控件核心。

未收录 Animate UI、React Bits、Aceternity 或 Magic UI Pro 源码。新增来源时记录固定版本、原文件、许可、必要声明和本地改动；不能只写“参考某库”。整体保留 GPL-3.0-only，第三方声明保留各自许可，详见 [THIRD-PARTY.md](../THIRD-PARTY.md)。旧 Desktop-UI-Kit 仓库保持独立，后续工作只在本项目维护。

## API 与组件行为

GlassField、展厅搜索和 GlassSelect 聚焦时保留静止时的细边颜色、内高光和投影。普通焦点沿同一轮廓向外叠加柔光。玻璃区域可用 `--eu-glass-environment` 指定附近的环境色，未设置时使用当前主题的默认色。玻璃主题按 `2c54183` 的光照曲线生成鼠标光晕、表面光斑与按压扩散。纹理在需要时生成，输入帧移动现有画布。默认入口独立加载。玻璃建议菜单和增强字号菜单共用面板着色、曲面折射及进退场的分层处理。两套建议列表的局部聚焦、键盘与滚动复验见[搜索与光照](verification/gallery-v16.md)。增强选择器的展开态沿用同一光晕，错误字段使用主题错误色，高对比及系统强制配色使用实线轮廓。玻璃弹层动作区的末端内距与底部内距相等，正文仍可独立滚动。Portal 中的按钮以捕获阶段观察按压和释放，点击、Enter 和空格由原语义控件处理。GlassSlider 在原裁剪轨内平移完整圆条，填充端与把手共用数值与方向。拖动时光条端点只允许在 1 CSS px 内短暂跟随，时长 55ms，减少蓝色填充在镜片下切换。键盘和减少动效模式立即贴合。 GlassSlider 镜片在缓存折射前单独柔化背景取样。按住、移动、暂停和折返共用同一个清晰度目标，按住期间使用固定的放大比例和低色罩，避免在速度变化时改变镜片取样几何。松手从当前柔化值过渡到静止值。强制配色、增强对比和降低透明度走现有无滤镜回退。

默认控件保留 HeroUI v3 API。Button 使用 `onPress`、`isDisabled`、`isPending`；RadioGroup 内使用 Radio，没有 `.Item`。复合组件查已安装版本的 `node_modules/@heroui/react/docs/components/`，不能混入 v2 或其他库的属性。

两套接口对照以 [COMPONENTS.md](../COMPONENTS.md) 为准，维护时尤其留意：

- 默认 Field 使用 `onValueChange(string)`；GlassField、GlassSelect 使用原生 `onChange(event)` 和 `disabled`。
- 默认 SelectField 按实际开启菜单的输入决定选项高度。鼠标 40px，手指和笔 44px，键盘或辅助技术依主指针选用行高。展开期间换用另一设备仍按原坐标选值，下次展开重新决定。长内容可以自然增高。
- 默认 ToggleField 使用 `isSelected/onChange`，GlassSwitch 使用 `checked/onCheckedChange`。GlassSwitch 的 `label` 是可访问名称。外部可见标签以 `htmlFor` 关联开关的 `id`，点击文字也能操作。
- GlassButton 首选 `pending`，也兼容继承的 React Aria `isPending`；两者任一为 true 时进入等待状态。按钮禁用使用 `isDisabled`。
- GlassSegmented 保留 radio 语义、方向键、Home/End、禁用项跳过与单块 GlassSelection。选中底保留像素位移，窗口收窄时及时对齐，实际内容横溢和用户缩放仍由浏览器处理。抓住玻璃标题栏的分段时，单块镜片以所选按钮的中心随文字一起形变。标题栏捕获拖动，所抓子控件保留自己的弹簧，其他子项随标题栏整体移动。
- GlassDialog 的 `trigger` 是按钮内文字或图标内容，不能传入另一个 button。省略 trigger 时，以 `open/onOpenChange` 接外部触发器。`className` 作用于实际材质面板，`hideFooter` 隐藏内置页脚，`closeButtonLabel` 命名右上关闭按钮。
- 默认 Drawer 的尺寸设置在 `Drawer.Dialog`，`Drawer.Content` 是全屏定位层。玻璃抽屉使用 `GlassDialog variant="sheet"`，保留四边间距与四角圆角。

玻璃控件保留原材质 DOM 契约，不能通过给 HeroUI 复合节点添加 `dk-*` 类伪装实现。`eu-*` 与继承的 `dk-*` 是内部样式；业务代码应使用公开 props 和自身布局容器。

页面组合不提供后端。SettingsStarter 的 save 由应用接入真实请求，失败保留输入，成功才推进已保存快照；DataListPage 是内存筛选，未提供服务端分页或虚拟滚动。整行已作为操作按钮时，其 renderItem 内不嵌套独立交互控件。

## 主题、Portal 与层叠

Theme 与 GlassTheme 各自通过 PortalProvider 将浮层放入当前主题根。GlassTheme 可以独立使用；它的 mode 不自动继承外层 Theme，联动时显式传入。减少动画会尊重系统、自身 motion 和外层 Theme 的要求。

不能对主题根或浮层祖先施加会改变 fixed 包含块的 transform、filter 或裁剪。展示卡片若包含内层主题及其 Portal，应把材质放在独立背景层，避免让整个内容进入额外的 z-index、transform 或 filter 堆叠上下文。

默认 Theme 需在当前作用域重绑 HeroUI 直接读取的 `--border-width-field`、`--radius-field`、`--color-field`、`--color-field-hover`。仅修改其上游根变量可能遗留字段外观。玻璃新增的作用域前缀使用 `:where()`，避免提高原材质选择器优先级。

默认 DialogPanel 直接组合 HeroUI 3.2.8 的 Modal 或 Drawer。玻璃 Dialog 的 portalContainer 适合已经建立稳定宿主的业务页面，省略时沿用主题 Portal。展厅玻璃顶栏和浮层共享外壳材质根，示例卡只有进入视口才启用其独立运行时。

## 浮层与动效生命周期

默认 Modal 保留 HeroUI 成套的进入退出协议。不能只延长面板动画：遮罩的 fill:none 动画若先结束，会恢复 opacity=1，直到后代动画结束才卸载，造成关闭回闪。Drawer 使用自己的上游协议，不能直接套用 Modal 的时长修复。

玻璃浮层由 `src/glass/overlay-lifecycle.ts` 配合 React Aria 的公开 `onEnter/onExit` Promise 接口管理：

- 镜片和宿主在进退场保持 opacity=1，遮罩单独淡入淡出。中心弹窗用同一可反向进度驱动文字、着色和原有折射滤镜。文字退去时仍有足够底色与折射，接近退出末帧再收掉材质，避免背景标题穿过弹窗内容。玻璃抽屉沿原方向离开，最后一帧也要考虑边缘投影。增强选单以原生 picker 的开合进度控制镜片、填充、边缘、投影和选项文字。玻璃提示的光学强度和文字也随开合收放。在抽屉内打开原生增强选单时，第一个 Escape 交给选单，第二个才关闭抽屉并归还焦点。
- 等待遮罩和实际材质面板的动画；处理 pending、下一帧才出现的动画、取消、重新打开与卸载。
- 只等待这两个表面，不让内部装饰的持续动画阻止弹窗关闭。
- 滚动锁保持到 Portal 实际卸载，避免背景在最后一帧退出前移动。
- 能支持现代 CSS 过渡的浏览器使用实际呈现值反向。默认 Modal 的遮罩、容器与面板位移共用 200ms 退出与同一缓动，中心弹窗沿入场的 4px 短路径返回；支持键盘揭示延迟的 React Aria 用 data-entering 启动进入。玻璃监听实际镜片与遮罩的动画或过渡完成。较早浏览器继续使用原有成对关键帧。

上述生命周期须结合实际样式与目标浏览器检查，jsdom 不能验证折射帧、GPU 表现或真实 WebKit 行为。HeroUI 禁用/等待样式含 pointer-events:none，无样式测试里人为构造的指针路径可能在浏览器中不可达；原生和键盘禁用测试之外，还需检查恢复后的首击。

一个节点的同一动画属性只由一个机制管理。连续效果响应系统和应用偏好，在隐藏、离屏或卸载时停止并清理监听与观察器。`GlassTheme effects={false}` 关闭可选光学/输入运行时，保留静态 CSS 材质；减少动画保留可操作结果。

增强选择器的菜单与外部选择框独立交互，不支持 base-select 时保留原生选择器。两枚结构 hr 默认使用 inline display:none；不能重新添加 hidden 属性，避免 Tailwind preflight 的 important 隐藏规则压住支持分支的镜片。尺寸层仍需隐藏视觉内容并保留 aria-hidden。光学与增强下拉依赖目标浏览器，未经实际验收不能取消 glass 的 experimental 标记。

玻璃弹层在自身入场完成后检查焦点。若触发控件已经 inert、页面主体仍持焦，且该弹层位于最上层，则聚焦可见标题；保留已聚焦的输入、嵌套弹层和其他有效目标。无关的页面过渡不能阻塞进入或归还焦点。

默认 TooltipGroup.Item 和 GlassTooltipGroup 内的 GlassTooltip 在同组触发器间隙不大于 24px 时沿用当前气泡，测量旧位置与新锚点的位置和尺寸。快速折返从当前绘制位置接手。触发器通过 React Aria 管理悬停、焦点、Escape 和描述关系；独立组与远距触发分别处理。两套的减少动效设置需要在安装包内各自生效。

## 展厅边界

展厅用于选风格、看组件效果、试交互和取代码。`preview/main.tsx` 当前只接入 foundation 的 12 个展示条目和 glass-collection 的 10 个展示条目。它们是示例数量，不是公开组件数量。

动效、分栏和页面组合的实跑示例位于 `/review/`。运行 `npm run verify` 后执行 `npm run review:build` 生成该页。对外展厅仍按默认和玻璃两种风格浏览。[历史旧预览位置](../HANDOFF.md#版本沿革)

页面导航、搜索、卡片、操作和浮层通过 `preview/shell/` 使用所选风格的真实控件。玻璃背景持续存在，不在打开弹窗时临时覆盖整个视口。公共控件视觉应进入 `src/`，展厅专属样式只负责展示布局与场景。

玻璃 Inspector 与其内部示例通过 `preview/shell/inspector-portals.tsx` 共用 `.eu-suite-overlay-target`，外层也必须进入同一容器。仅将内层放进预先空置的兄弟容器会受到外层 Modal 的 inert 处理；不能手工删除 inert 或将整个容器标成 top-layer。Inspector 宽度选择器需有明确优先级，避免被组件内部 @scope 的默认宽度覆盖。

## 目录、生成物与交付

机器目录源为 `scripts/catalog-data.mjs`。`libraries` 仅有 default 与 glass，条目 `library` 表示风格，`category` 表示技术类型。新增或变更公开导出时，同步类型、手册、示例、来源，再运行 `build:catalog` 和 `check:catalog`；后者比较生成目录与真实构建入口。按所选 library 的 styles 接入，不给 glass 独立消费者额外加入默认 CSS。

registry 提供 AI 规则与默认设置页模板，不是已经托管的公共安装服务。规则写入自己的文档，不覆盖消费项目已有的代理规则。

| 路径 | 维护职责 |
| --- | --- |
| `dist/` | ESM、类型与编译后的组件样式；由库构建生成 |
| `out/` | 网页构建输出；不进入 npm 安装包 |
| `out/downloads/` | `scripts/build-preview-downloads.mjs` 生成的安装包与文档下载 |
| `catalog.json`、`registry/items/` | 由目录源和 registry 源生成；变更后保持同步 |
| `artifacts/` | 本机测试产物，含已交付报告的原始截图、录像、采样与索引。按实际用途区分归档和可重建的临时文件 |
| `VALIDATION.md`、`docs/verification/` | 按提交记录验证范围。历史摘要保留原源码版本 |

主展厅构建与已交付报告共用 `out/`。重新构建展厅时会更新自己的入口与资源，仅清理上次构建清单中内容未被修改的过期资源。独立示例由 `npm run review:build` 写入 `out/review/`。保存新一轮前后对照时，给采集脚本和报告生成器另传目录，保留原始图片、录像和清单。

新截图与录像会核对服务返回的生产入口和对应 checkout 的 `out/`。构建开始与结束均为同一干净提交时，构建清单会记录该提交号。旧入口缺少构建清单时可记录入口摘要。重建报告沿用采集记录。最早一轮全量巡检的原始清单缺少版本，导出已有本机归档会保留当时的 HTML 与图片。

修改忽略规则时，用 `git check-ignore --no-index -v -- <路径>` 同时核对本机产物和应保留的源码、示例、许可与构建配置，再用 `git ls-files -ci --exclude-standard` 核对已跟踪文件。Windows 上的目录和 registry 生成器写入 LF，`.gitattributes` 将这些 JSON 的检出行尾与生成结果对齐。

展厅下载的是 npm 安装包。`package.json` 的 `files` 显式列出分发目录，并用排除项过滤目录内的私有环境文件、日志和备份。修改这些规则后，先用 `npm pack --dry-run --json --ignore-scripts` 看文件清单，再用 `npm run verify` 验证真实打包和安装。

代码分块策略变更时同步核对 `scripts/offline-preview.mjs`；未重新验证的单文件离线流程不能继续标成可用。源码交接需包含锁文件与构建配置，不能把仅含部署输出的 Site 归档当作开发源码。

本地源码、GitHub 提交和线上部署分别核对版本。私有 GitHub 快照保留源码、测试、文档、许可及构建所需素材。原站点绑定留在原维护环境。

页内搜索用一个 SVG 圆角矩形包住字段、定位后的建议及 `resultsRef` 指定的整个结果区。候选优先朝结果区展开，贴边时为可操作的选项腾出空间。滚动或结果变化时重新测量可见范围，羽化遮罩始终允许底下的指针操作。高对比模式直接显示内容。全局搜索的原生 dialog 负责焦点和模态语义，分别绘制输入栏与结果面板。多行输入保留原生文本框语义，用 aria-controls 关联结果列表，用 aria-activedescendant 指向当前选项。入场约 250ms、退场约 200ms，途中反向从当前帧接管。原生窗口在可见退场结束后才关闭、归还焦点并提交选择。玻璃文字先退，镜片持续取样，输入栏和结果面板各自收掉光学输出。结果高度从当前显示帧接管，减少动画时直接更新。搜索索引及选中后的动作由调用方提供。

二级滚动条在一次滚动中按该滚动区实际消耗的轴向位移判断，阈值为 128 CSS px。Chromium 的 100px 与 120px 单次滚动保持隐藏，同手势两次累计超过阈值时显示；物理滚轮的每格距离取决于设备和系统。滑块显隐和让位共用进度，直接操作滑块立即响应。增强系统选单按选项相对触发器的实际移动采样。一级轨道在页面溢出时常显。

玻璃增强滚动条将跟随主题和场景的半透明材质绘制在滑块上，轨道保留背景连续性。高对比和降低透明度使用实色滑块，原生选单使用系统允许的透明轨道及主题颜色。

指针离开视口、按键已松开、窗口失焦或捕获取消时收尾。捕获会重定向目标，组件内部的元素边界不能用来判断出界。回复合控件的测试应先用真实指针开始，再越过视口或以 buttons=0 回来，确认能继续抓取且没有误选。[W3C Pointer Events](https://www.w3.org/TR/pointerevents/#the-pointerout-event)

### 玻璃物理作用范围

拖动和按压先找命中的前景操作器或表面。独立变形默认最多一层，只有获准的低密度组合最多两层。父容器整体移动时，内容随行不计为独立变形。接触高光和折射强度脉冲始终由前景接收，键盘激活同样遵守这一范围。静态折射仍按原材质渲染。

| 命中位置 | 独立变形 | 接触光 |
| --- | --- | --- |
| 普通按钮、收藏、面板操作、标签与普通分段 | 当前控件。选中镜片同步按钮，不额外带动轨道、卡片或弹层 | 当前控件 |
| 可编辑输入、选择器、滑块和开关 | 有玻璃物理层的控件各自响应。装饰输入把输入与图标视为同一表面。原生选单保留选择和滚动，增强选单仅在本身镜片内响应 | 有物理反馈的前景控件或滑块把手；原生选项无接触扩散 |
| 搜索选项、Spotlight 输入、普通链接、指南下载链接、滚动条、代码、阅读正文和只读文本 | 使用原有选中、编辑、下载、拖动、滚动或选字行为，无祖先物理反馈 | 无接触扩散 |
| 直接拖阅读、影集、卡片、弹窗、抽屉、提示或搜索面板的空白与标题 | 前景外壳及其内容共同移动，里外相邻表面保持各自状态 | 前景材质 |
| 首页和影集标题岛的品牌、风格分段 | 当前控件及直接相关标题岛，最多两层。接入、主题和源码按钮不联动 | 当前玻璃控件 |

批准例外须同时满足四项：区域信息密度低；联动解释前景与父件的功能关系；不会与输入、选字或滚动争夺指针；明确写出唯一的直接父件，接收后不得再次传播。更改例外时同步更新[组件和展厅逐处清单](../preview/shell/glass-gesture-policy.json)。清单以「触发区／父件或无／理由」记录公开导出、11 张玻璃卡、首页补充区域和影集；P01、P02 同时给出实际父件和来源位置，绑定展厅标记并由浏览器审计。当前展厅只有标题岛声明 `data-eu-glass-host="group"` 和 `data-eu-glass-pair`，品牌链接显式引用对应父件，如 `data-eu-glass-link="P01:parent"`；风格分段仅在直属导航声明 `data-eu-glass-link="P01:selection"`。影集用 P02。缺少任一侧许可就使用前景默认策略。双侧标记不会继承。命中嵌套表面、跨 GlassTheme、模态或 Portal 时，禁止越过该边界继续寻找父层。不要在高密度卡片、表单或任意后代容器上批量添加配对标记。

`pre`、只读输入和滚动条天然保留原生手势。其他可选文本可用 `data-eu-glass-static` 明确退出自己和祖先的物理响应。鼠标和触屏轻按只启动允许的接触范围；超过拖动阈值才发生位移，触屏纵移优先滚动。释放、失焦和窗口出界会收尾。持续接触光只绑定前景材质；移动时的基础指针光不会让父件变形。Enter 或空格可反馈当前控件，不开启父件配对；焦点环独立。系统和应用减少动效省略形变、接触光和回弹，保留点击、选中、焦点和拖动取消。

封面骨架维持 180ms 慢请求门槛。资源就绪后立即清除 aria-busy，骨架与内容在同一个占位双向淡入淡出，两个图层的几何和 68×68px 封面尺寸固定。快速折返从当前透明度继续，系统与展厅的减少动效直接切换。

所有 GlassButton 主操作共享无色描边的材质规则及中性的可见键盘焦点。安装区下载采用同套主操作材质并保留原生下载链接语义。次要操作保留描边，轻量操作保留原有弱层级。系统强制配色使用清晰的原焦点轮廓。

## 修改后的核对

动效复核用同一操作比较正常、系统减少和应用减少三种路径。除最终状态外，取入场中关闭、退场中重开、文字换行和拖动中的实际帧。列表重排用短位移，等待状态占用接近内容的空间。懒加载切换保留当前视图，用户在等待期间打开的面板应走完自己的退出，再把焦点交给新视图。[生产预览复验](verification/gallery-motion.md)

先读 AGENTS、PROJECT_MAP、对应类型和来源。行为改动运行 typecheck、test、build；公开导出或安装路径改动还要核对 catalog 和真实消费者安装。浏览器检查围绕实际变更覆盖明暗、禁用/等待、键盘、焦点返回、窄窗、减少动画；玻璃额外检查降级、独立菜单、退出材质与清理。

只记录真正执行的结果，分别说明自动化、浏览器观察和未验证环境。通过类型检查或测试不能替代视觉验收；后续能力按实际项目需要加入，先明确用途、状态、风格、来源及验收目标。

## 展厅与文档示例复核

展厅和影集的本地链接支持 mode、motion 和 scene 查询参数，离线 HTML 使用同一导航逻辑。复制示例单独运行时跟随系统，传入 mode 可与宿主页面同步。补查页由 `npm run review:build` 独立构建。公开导出、示例或字号变更时，更新逐项覆盖并重走浏览器流程。[复验说明](verification/design-audit.md)
