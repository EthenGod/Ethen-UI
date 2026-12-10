# 默认与液态玻璃逐组件审查

本轮从包的实际导出、组件目录和已跟踪的实现文件建立清单。默认 49 项、玻璃 15 项、按需动效 7 项、分栏 3 项、页面组合 4 项，共 78 项。每项的实现、交互含义、复验入口和个别边界列在本文后半部。消费项目另外检查五个入口合计 62 个类型导出、两份 CSS、目录 JSON、CLI 和两个注册表条目。[公共清单](../../catalog.json) · [项目地图](../../PROJECT_MAP.md)

## 版本与证据

| 阶段 | 源码 | 可核验的证据 |
| --- | --- | --- |
| 开始点 | `main 8e5de01`，当时 #21 尚在独立分支 | 记录 GitHub 开放事项、124 个文件路径、真实 npm 导出与原始截图。云端查询未发现开放的 GitHub issue，仓内问题清单另计 |
| 并入新的主线基准 | [`73e67c0`，PR #21](https://github.com/EthenGod/Ethen-UI/pull/21) | 已合入的标题岛共用形变随代码进入后续两侧基准。其 Chromium 复验与本轮结果独立 |
| 视觉、动效和兼容定稿 | [`3f20cf1`](https://github.com/EthenGod/Ethen-UI/commit/3f20cf182363ba394f184f1888707ae211aed5b3) 与 [`bcea826`](https://github.com/EthenGod/Ethen-UI/commit/bcea8269eadee6e7eac23f672262b3beb639b249) | 修正骨架示例、覆盖程序与选择器双条件。深浅两套完整采图、真实下载包和性能起点均绑定后者 |
| 性能候选 | [`25a9526`](https://github.com/EthenGod/Ethen-UI/commit/25a952612ce85c5cf0b0633d92ba68fa372db68a) | 与 `bcea826` 的差异仅在行内候选和数据列表的渲染。复验生产展厅、离线入口、独立用例及安装包 |
| 首轮交接 | [`ed12f80`](https://github.com/EthenGod/Ethen-UI/commit/ed12f80b2c29f7e04d62d370386b7fc74ed8756d) | 补入接入指南、验证索引、开放项及部分 CSS 能力的监听器回归断言。历史 #19 的性能结果有[独立记录](component-performance-round2.md) |
| PR #22 合并前修正 | [`b96b50b`](https://github.com/EthenGod/Ethen-UI/commit/b96b50b89dd13a21f3b1ae8948e12f3e4751cc5f) | 保留两套行内搜索优化。DataListPage 恢复 `73e67c0` 的实现，补入同一行对象随新数组刷新时的显示与提交断言 |

证据中的中间本地提交 `30a8db4`、`7c39c5d` 因 GitHub 的提交邮箱保护未推送。相同文件树分别以 `3f20cf1`、`d4bf1b5` 保存，树哈希可查 `stages/revisions.json`。后续兼容定稿与性能对测直接使用表中的新基准。

测量两侧从「接入项目」下载的文件都叫 `ethengod-ui-0.1.0.tgz`。SHA-256 分别为 `300d6b5ff48eaa9e371df779f5bdcd5b92a7d1fa65bdada560d6e68ea85b7bbf`（视觉兼容基准）与 `79fd96238bfdb74271d78dc7cf963853017ee54207d816cfa06ba373de2dab97`（性能候选）。首轮证据包还提供 `ed12f80` 的下载包及其独立哈希。

本次构建使用 Linux、Node 24.22.3 和 npm 11.19.1。视觉对照册包含 17 个可切换场景、60 张组件或打开状态图片，另有 4 张真实浏览器菜单图和 8 张折射/静态回退对照图。证据包保留无损原图、原始检查 JSON、逐次性能数据、安装和复放脚本。仓内只登记方法和结果。

## 已通过

- 从生产展厅实际进入默认和玻璃的 13＋11 张卡，操作阅读首屏、浮层详情和影集。独立入口对 41 个用例执行宽、窄、矮三种组合，123/123 通过，留存 297 张截图、16 组主题检查和 56 组显式偏好检查。包括实际公开到包、展厅没有独立卡片的动效、布局、组合与钩子。[独立用例及覆盖映射](../../scripts/design-coverage.mjs)
- 逐动效检查进入和退出方向、反向切换、打断、焦点与滚动恢复。对系统与应用明确指定的减少动效检查最终状态、可操作性和几何。装饰扫光和移动边框允许静止，文字、标签、说明、分隔线、静态头像及容器单独列为稳定画面。数字、进度、页签、可调分栏、抽屉、滚动条和玻璃镜片各按自身语义检查。首次检查边框光带时相位有差异，两帧与关闭态的像素对照确认光带确实在移动。[动效复放](../../scripts/design-motion-coverage.mjs)
- 安装包的普通入口保留 HeroUI v3 的真实组合 API。消费脚本比对了 30 个直出对象的引用，五入口的运行时名字与目录逐个一致。按入口导入全部 62 项类型，校验 CSS 声明、JSON 导入、CLI 查找与注册表内嵌文件。普通消费构建检查加载的模块边界。导出分类、CSS 路径、上游与复用条件从打包后的文件读取。[入口检查](../../scripts/check-catalog.mjs) · [打包消费检查](../../scripts/check-consumer.mjs)
- 真实消费项目是一个有影像 ID、交付队列、偏好保存和校样弹层的 React 应用。分别打开只导入 `styles.css` 的默认页和只导入 `glass.css` 的玻璃页，在宽屏正常动效和窄屏减少动效完成四组操作。覆盖行内检索与全局搜索、前导零、选择与提交、503 保留输入后再保存、重置，以及共用稳定宿主的嵌套弹窗两次 Esc 逐级回焦。包内设置页注册表示例实际复制编译。另在没有 DOM 的 Node 进程用五入口渲染 HTML。两个宽窄/主题组合通过真实 `hydrateRoot`，接管后可操作搜索、玻璃开关、分隔条和保存按钮。[接入规格](../../AI_INTEGRATION.md)
- 从「接入项目」下载指南、README、tar 包。按显示的本地安装命令安装。比对下载指南与包内指南、注册表与原文件，并对目标项目的 `AGENTS.md` 做字节检查。目标原有的 251 字节完整保留。独立写入项目专属接入小节，并按包内原文追加 17 行、2,446 字节的基础规范，包含首尾适用范围说明。第二次接入零新增，目标文件 SHA-256 均为 `9d4610caa75da5d3a5b8c2c973198f00a9539a17607a7260f57baa65b9d6233f`。原文块 SHA-256 为 `c6b7a46186663f2da6669d8572da24fb90059064319715ac1c44f19152989d47`。另以缺失目标文件、已有原文与 CRLF 业务规则两种起点复验，分别完成新建和独立追加，重复运行均只保留一组原文。以上是接入者根据指南执行的步骤，注册表中的规则文件另有其目标路径。[下载与接入旅程](../../scripts/design-user-journey.mjs)

代码候选通过 TypeScript、51 项单测、构建、28 段示例和安装包消费。交接分支补入第 52 项部分能力回归，用同一断言在旧版得到失败、修正后得到通过。首轮审查的 Chromium 生产/离线套件为 **100/100**。运行时为 `25a9526` 的已校验生产输出，验收脚本包含 `bb2e8ed` 的采样修正。动效复核另有 82 次独立用例访问、3 种控件模式、6 次展厅/影集旅程，恢复、默认和玻璃专项、影集、页面组合及四种风格/HTTP/文件下载入口分别重放。[浏览器回归](../../scripts/browser-check.mjs) · [工程入口](../../package.json)

三处非首轮全绿的结果也保留在证据包。中间构建的页面滚动条收敛断言有一次失败，随后候选整套该项通过，单独两轮各查两种风格均通过。当时的候选首次用旧采样脚本运行是 99/100，清空搜索时偶尔漏到卡片移动帧。独立候选重放 5 次有 3 次出现同一断言，浏览器事件记录都能看到实际创建的 160 ms transform。现改为输入前开始按渲染帧观察，捕获本次新创建的动画并停在原有的 54 ms，继续验收移动中的命中、弹窗完整盖住视口、Esc 及还焦。四组修正后独立重放通过。[真实卡片采样](../../scripts/check-glass-card-drag.mjs)

影集的首次专项在 320px 默认页报等待态按钮文字偏移 1.671875 px。独立采样发现原位按钮正随页面滚动条的预留宽度入场而收窄，文字宽始终为 56 px。保持同一按钮状态时，测到宽度最高 246.21875 px，稳定后为 242 px；四组对照中稳定的就绪与等待态文字起点都是 81 px。验收改为等候实际的滚动条宽度过渡完成再比较，保留原 1 px 门限。一次与整套回归并行的裁切复验采到了从 675.44 到 479.73 px 的真实中途折返和最终恢复，因不足两帧中间宽度而失败。这次记录单独保留。最后独占浏览器重跑，两套影集的 8 组窗口/动效组合全部通过，包含文字位置、裁切方向、中断和还焦。[影集专项](../../scripts/motion-samples-check.mjs)

## 已修复

| 位置 | 复现与结果 |
| --- | --- |
| DataListPage 复用行对象 | 消费方原地修改已选行，再传入新数组，行的 id、对象引用、渲染函数及选中回调都稳定。`ed12f80` 仍显示 Forest，点击却提交 Live grove。恢复主线的逐行渲染后，标题和回调都读取 Live grove。[回归测试](../../tests/recipes.test.tsx) |
| 默认骨架的可复制用法 | 系统深色，独立示例显式请求浅色，原代码仍呈深色。示例向实际 Theme 传递 mode 后得到浅色。反向组合亦复验。对照册的「显式骨架主题修复」可看前后两组画面。[示例](../../preview/gallery/foundation.tsx) |
| 两套骨架与展厅计数 | GlassSkeleton 先前没有公共导出到独立示例的映射，默认骨架主要借列表加载态覆盖。补齐两个独立用例、占位尺寸、装饰/忙碌语义、正常扫光与减少动效断言。展厅脚本改从实际卡片读数量，同时核验卡片恢复完整。[示例检查](../../scripts/design-fixture-review.mjs) · [展厅检查](../../scripts/design-motion-shell.mjs) |
| GlassSelect 增强条件 | CSS 需要 `appearance: base-select` 和 `selector(::picker(select))` 同时成立。原滚动观察器及指针分支仅查后者。部分能力模拟中，原生外观的字段仍安装 5 个滚动/指针等监听。双条件修正后为 0，仍能提交相同选项。此差异由受控能力模拟复现。完整支持和完整回退的实测见下节。[React 控件](../../src/glass/controls.tsx) · [指针与光学运行时](../../src/glass/glass-runtime.js) |
| 注册表的接入规则 | 规则条目原本只指向指南。新增直接说明，从实际安装的指南读取原文，另写项目小节、保留原规则并避免重复。同步生成的注册表 JSON。消费端从包内读取校验。[规则源文件](../../registry/agent-rules.md) |
| 打包后的玻璃设计说明 | DESIGN 与材质来源说明仍称标题岛的父、子控件分别变形，与已合入的 #21 实现、手势清单和维护契约矛盾。两处改为一次手势由一个表面承担，配对子项随标题岛移动。保留上游版本与许可。真实安装包再次回读设计和来源文本。[设计规范](../../DESIGN.md) · [材质来源](../../src/glass/SOURCES.md) |
| 严格类型接入说明 | 在生产消费项目的依赖树中，`skipLibCheck: false` 只在动效入口的第三方声明报 TS2320。直接导入 `motion/react` 可复现。保持运行时和 React 类型，单独把 `csstype` 从 3.2.4 锁为 3.2.2，五入口的严格检查和 Vite 构建均通过。已在接入指南列出具体版本。其余项目的锁文件仍须各自验证。[接入指南](../../AI_INTEGRATION.md) |

## 两套视觉与实现兼容性

| 对照场景 | 默认 | 液态玻璃 |
| --- | --- | --- |
| 按钮、字段、提示 | 实色主操作、描边或幽灵次操作，输入边界与静态帮助文字有固定层次。错误和等待同时有文字或符号 | 同类操作沿用相同层级，底板透色并保留内缘。图标操作在焦点与悬停时展开说明 |
| 开关、滑块、选中项 | 开关以填充色标记、音量用圆柄与数值。页签用选中底板切换内容 | 开关与音量使用可拖镜片，分段按钮共用一个选中层。深色音量条的细部较柔和，可同时读数值与位置 |
| 加载与静态内容 | 条形骨架对齐封面和文字，明色条与底色接近。内容进入后保持排版 | 占位形状与分组采用玻璃材质，底板亮度随背景变化。减少动效时形状仍在 |
| 阅读预览和版面设置 | 深色遮罩压暗后方同一封面，提高正文分离度。边缘抽屉贴边进入 | 阅读窗保留后方封面纹理，前后两幅相近照片同屏可见。抽屉四边留空，圆角完整，结束关闭才释放底层滚动 |

297 次采样中，可见界面字号属于 12、14、17、26 px 四档，检测范围内裁切项为 0，页面横向溢出为 0。结合深浅主题、实际状态和窄窗画面，本轮视觉判断是两套风格都足以支撑完整页面。默认从字段、按钮到阅读窗都依靠清楚的轮廓与文字层级。玻璃在开关、分段、滑块和浮层中重复使用同一种镜片语言。最影响阅读的差别出现在暗色双封面重叠处，足以留给 Ethen 用打开态直接决定。

基础操作采用 HTML button、input、select、form、列表与 CSS 布局。默认复合状态、键盘与焦点来自 HeroUI/React Aria。玻璃复用原生值和表单提交。CSS 过渡、Web Animations、可定制 select、backdrop-filter 与 SVG 折射分别检查能力和偏好。控制器在卸载时清除监听器、观察器和光学资源。已检查强制颜色、减少透明度、提高对比度及关闭 effects 时能读、能选、能关。[默认实现](../../src/components/index.ts) · [玻璃样式](../../src/glass/material.css) · [玻璃运行时](../../src/glass/glass-runtime.js)

| 能力 | 实现与边界 |
| --- | --- |
| 默认浮层与尺寸过渡 | CSS 单独用 @supports 启用 calc-size 和离散过渡。React 状态、表单与焦点保留在控件层。展厅切主题时检查 startViewTransition、强制颜色与减少动效，再选择绘制路径。[默认样式](../../src/theme.css) · [展厅主题](../../preview/shell/appearance.ts) |
| 玻璃材质与隔离 | 基础玻璃样式使用 @scope 约束主题和嵌套边界。模糊、增强菜单和特殊遮罩另做能力判断。缺少 @scope 的旧内核可能忽略整段样式，未纳入本轮支持结论。关闭 effects 停止可选运行时，最终外观仍受该浏览器的 CSS 能力和透明度偏好影响。[控件样式](../../src/glass/controls.css) · [材质](../../src/glass/material.css) · [MDN 的 @scope 说明](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@scope) |
| 观察器与退出 | 搜索高亮孔与全局搜索依赖 ResizeObserver 跟随真实几何。光学运行时检查画布及观察器，边框光带可在 IntersectionObserver 存在时按可见性调度。玻璃浮层读取实际动画 finished，在尚未暴露动画时回读 CSS 时长。极老内核和具体嵌入式 WebView 的效果仍需按宿主复验。[搜索遮罩](../../src/search/focus-shade.tsx) · [浮层生命周期](../../src/glass/overlay-lifecycle.ts) · [边框光带](../../src/motion/border-beam.tsx) |

### 贴边抽屉中的 80 项选择

在安装好的包中用 `GlassDialog variant="sheet"` 包住受控 `GlassSelect`。视口 320 × 420，字段左右各约 33 px，宽约 254 px。分别靠近抽屉顶部和底部。在打开状态读菜单边界，滚动选项，再分别走 Esc 与 End、Enter、表单提交和关闭抽屉。

| 实测浏览器 | 打开、滚动与回焦 |
| --- | --- |
| Linux Chromium 159.0.8154.6 | 增强菜单在底边向上打开，顶部时向下打开，高均为 210 px。选项滚动约 650 px。第一次 Esc 回到字段，抽屉保留。End、Enter 提交末项 `v79`，关抽屉回到触发器 |
| Linux Playwright WPE WebKit 27.2 | 两处都使用增强菜单。底边时仍向下展开，高 102 px，底缘约 416 px。顶部时高 210 px。两处都容于视口，滚动约 650 px、Esc、末项提交和回焦通过 |
| Linux Firefox 159.0 | `appearance:auto` 的原生菜单。独立虚拟显示器中运行有窗口 Firefox，以系统指针和键盘操作，采集包含 GTK 菜单的屏幕。菜单在靠底时向上、靠顶时向下。全屏截图中两处菜单外缘都在窗口内，文档横向溢出为 0。两组滚轮前显示 00 至 08 项，之后可见约 29 至 36 项。第一次 Esc 仅关闭菜单，End、Enter 选择 `v79`，实际 FormData 与字段相同。下一次关窗回到原按钮 |

初次 headless Firefox 测试向页面发送按键时，系统菜单没有接到正确的 Esc 和 End。上述原生结果来自独立的有窗口系统输入复验，证据包含两次记录。三种引擎各做两套展厅合计 18 项操作。Firefox 与 WPE WebKit 各访问全部 41 个独立入口的 320px 深色减少动效场景，未发现横向溢出与页面异常。各引擎的动作覆盖深度见逐项表。

可定制选择菜单与 SVG 背景折射有独立的能力条件。WPE 能打开增强菜单。本轮 WPE、Firefox 的实际主题没有匹配减少透明度的偏好查询，观察到不透明的深色底 `rgb(24,25,27)`、无 backdrop 和零 SVG 过滤器。对照册保留了两者的真实菜单截图。另在安装包的 GlassSurface 后摆放斜纹背景，比较 effects 开/关的 600 × 350 实际屏幕。WPE 在浅色、深色两组均为零像素差。Chromium 两组分别有 19,317、19,313 个像素变化，可见边缘折射条纹。WPE 只验证了实际进入的回退分支。Safari 27.0 的可定制 select 和 27.2 的定位改进有上游说明。WebKit 对 SVG backdrop URL 的绘制另有单独问题记录。Apple Safari 的实际画面仍待设备验证。[Safari 27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/) · [Safari 27.2](https://webkit.org/blog/18515/webkit-features-for-safari-27-2/) · [WebKit 绘制问题 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)

## 性能实测

PR #22 保留了行内搜索的优化。在已打开的列表中移动高亮时，稳定的候选行可复用。默认与玻璃两套都用真实安装包验证了同 ID 替换数据、反转顺序及更换回调，提交值与当前选项一致。[行内搜索](../../src/search/inline.tsx)

下表保留 `bcea826 → 25a9526` 的原始配对测量。**DataListPage 的任务耗时下降 39.1% 属于已撤回的行缓存试验。** 合并候选恢复主线的列表行为，性能收益仅计入保留的行内搜索优化。[数据列表](../../src/recipes/data-list-page.tsx)

两份真实下载的包固定相同的第三方锁文件。宽 1024 × 800、浅色、正常动效。每个场景重新打开浏览器上下文，基线与候选先后顺序逐对交替。候选导航从已打开列表开始，按 20 次向下、12 次向上，再单独检查 Enter 提交、焦点、滚动与 ARIA。数据列表以 Tab、Enter 做 16 次真实选择，使用不可变的行和稳定的 renderItem、onSelect。CPU 数字来自 Chromium CDP Performance，单位为一组操作累计毫秒。Script 包含在 Task 中。数字不换算成输入到显示、帧率或 GPU 耗时。

| 场景 | Script 中位毫秒（变化） | Task 中位毫秒（变化） | 候选降低的配对数（Script，Task） |
| --- | --- | --- | --- |
| 默认 FocusSearch，800 项 | 97.9 → 74.9（-23.5%） | 391.2 → 352.3（-9.9%） | 7/7，6/7 |
| GlassFocusSearch，800 项 | 85.7 → 51.6（-39.8%） | 356.2 → 318.0（-10.7%） | 7/7，7/7 |
| DataListPage，800 行（已撤回） | 72.3 → 39.6（-45.3%） | 133.8 → 81.5（-39.1%） | 7/7，7/7 |
| 默认 FocusSearch，25 项 | 40.0 → 41.5（+3.6%） | 62.8 → 65.1（+3.7%） | 5/11，4/11 |
| GlassFocusSearch，25 项 | 26.8 → 24.3（-9.4%） | 45.8 → 43.6（-4.8%） | 6/11，6/11 |
| DataListPage，25 行（已撤回） | 27.3 → 27.9（+2.2%） | 52.5 → 50.1（-4.7%） | 5/11，5/11 |

800 项取 7 对。在已撤回的列表试验中，每组 16 次选中使 renderItem 调用从 12,800 次降至 32 次。25 项的表格取单独加测的 11 对，波动接近绝对差值，未观察到可复现的短列表整体提升。

首次打开与已打开后导航分别取样。800 项的 7 对测试中，默认首次打开 Task 为 146.2 → 161.4 ms，玻璃为 177.6 → 157.5 ms。另做 11 对专测首次打开，默认 161.0 → 168.4 ms（7/11 对降低），玻璃 147.3 → 161.3 ms（5/11 对降低）。首次挂载仍要建立全部候选 DOM，长列表连续导航的收益不能外推到首次打开。用 CSS 试验隔离滚动容器的样式计算时，配对结果没有稳定收益，该改动已放弃。

再对实际展厅 24 张卡及每种风格各 2 条搜索路径做 3 对正常动效操作，默认 15 条中 12 条的候选任务中位数较低，玻璃 13 条中 10 条的候选任务中位数较低。同轮默认的 selection、玻璃 surface 有上升，其他部分场景下降。逐场景 Script、Task、Layout 和样式重算的中位数与配对方向保留在 `perf/final-gallery-breakdown.csv`，不据此推算全库倍数。两套 24 张卡用相同的深色减少动效状态截取，共 2,299,840 个像素，逐像素差异为 0。另取默认搜索、玻璃搜索、选中行的正常浅色和减少动效深色共 6 个状态，4,218,000 个像素差异为 0，文本、ARIA、滚动与几何相同。

## 未覆盖

- **设备与系统。** 当前结果来自云端 Linux。macOS/iOS Safari 27.x、Ethen 的 Windows 目标 GPU、实体触屏与窗口真实失焦、Electron/Tauri、完整屏幕阅读器矩阵仍未测。Vite SSR 与浏览器 hydration 只代表此宿主，Next.js、RSC 和第三方 Portal 的具体结构另行验证。玻璃维持公开的 experimental 标记。

## 待 Ethen 决定

- **视觉取舍。** Ethen 可在离线对照册切到「阅读预览 · 已打开」的深色，看玻璃窗后同一封面的保留量是否影响阅读。切到「滑块」深色看镜片与细轨道的分离度。在「骨架加载」浅色对照封面与文字条的辨识度。本轮保持已调材质，等待 Ethen 对这三处的取舍。
- **展示范围。** 全部公共导出已进入复核清单，是否再给技术组合新增展厅卡仍由真实项目需要决定。远程头像错误、完整本地化长文本、屏幕阅读器逐态播报等个别边界写在对应行。性能证据覆盖下述实际负载与硬件环境。[开放项](../handoff/ISSUES.md)

## 目录与逐项复核

`git ls-files src preview registry tests/design` 得到 124 条路径。默认主题、聚焦层、主题 Portal 与媒体偏好对应主题及浮层用例。内部 `src/components/scroll-area`、`src/lib` 的指针边界/滚动测量及 `src/search` 对应滚动条、输入法、行内/全局搜索与嵌套视口操作。玻璃的材质、镜片弹簧、光学缓存、picker 滚动、overlay 生命周期与开关照明对应开关/滑块/菜单/抽屉及卸载。展厅 `preview/main`、`shell`、`gallery` 和 `samples` 分别通过导航、阅读区、卡片与影集真实路径进入。注册表的规则、设置示例及生成的两项 JSON 通过实际安装项目回读。源码注释、许可证与非可执行资源按所属目录登记。完整文件名和每个导出的入口、源码、样例及上游指向见证据包内清单。[项目地图](../../PROJECT_MAP.md) · [覆盖程序](../../scripts/design-coverage.mjs)

逐项表的用例 ID 可在构建后通过 `/review/?case=<ID>` 打开。单一 fixture 可以承载多个真实控件，表中的复验列注明实际触发了什么。静态内容和上下文钩子的验证附着到使用它们的表单、主题和页面。

### 默认风格 · 49 项

公开导入为 `@ethengod/ui`。

| 导出与实现 | 视觉、状态与动效 | 实测入口与范围 |
| --- | --- | --- |
| **Accordion** · [HeroUI accordion](../../src/components/index.ts) | 展开内容时高度随正文打开，折回收起。面板内的文字保持静止。 | `default-accordion` · 图库展开第二项、键盘切换与焦点 |
| **Avatar** · [HeroUI avatar](../../src/components/index.ts) | 资料卡上以头像首字为固定身份标记。关注状态只在按钮处变化。 | `default-card` · 资料卡静止帧、窄窗与关注切换。远程头像失败重试未单测 |
| **Button** · [HeroUI button](../../src/components/index.ts) | 主、次、幽灵、危险与禁用各有层次。进行中禁止重复激活，完成标记原位出现。 | `default-buttons` · 收藏双向、异步完成、禁用以及表单提交 |
| **ButtonGroup** · [HeroUI button-group](../../src/components/index.ts) | 相邻按钮连成一组，首尾保留外圆角。选择百分比时由进度条反馈。 | `controls` · 25% 与 75% 两个真实按钮及圆角测量 |
| **Card** · [HeroUI card](../../src/components/index.ts) | 头像、标题、说明和操作纵向排列。卡片本身稳定，关注反馈归按钮。 | `default-card` · 资料卡关注、桌面/窄窗截图 |
| **Checkbox** · [HeroUI checkbox](../../src/components/index.ts) | 明确区分选框轮廓、勾选与禁用，开关两向变化后文字的位置稳定。 | `default-selection` · 导出内容勾选与禁用用例 |
| **CheckboxGroup** · [HeroUI checkbox-group](../../src/components/index.ts) | 共享标题，把选项分别纳入表单。组标题保持静止。 | `controls` · 按空格改变「水印」并保留「图注」 |
| **Chip** · [HeroUI chip](../../src/components/index.ts) | 软底、短标签承载分类。静态「校样」无持续循环。 | `controls` · 独立控件页检查文本与运行中的动画 |
| **ComboBox** · [HeroUI combo-box](../../src/components/index.ts) | 输入和箭头打开菜单，焦点可回到输入。弹层和选中标记承担反馈。 | `controls` · 键盘重开、依次选择三个城市、检查焦点 |
| **Description** · [HeroUI description](../../src/components/index.ts) | 次级字号和颜色，跟随关联字段。帮助文字与正文分层。 | `controls` · 表单说明、无障碍关联和窄窗布局 |
| **Drawer** · [drawer](../../src/components/drawer.tsx) | 从相应边缘进退，按下再反向或取消时恢复。内容可滚，关闭回到触发器。 | `list` · 详情、阅读设置及矮窗触摸关闭 |
| **FieldError** · [HeroUI field-error](../../src/components/index.ts) | 空值出现文字错误并设置无效状态。输入恢复后错误消失。 | `controls` · 清空备注再补回、保存与错误关联 |
| **Form** · [HeroUI form](../../src/components/index.ts) | 可提交表单由真实输入驱动。错误、等待和成功各有可辨文字。 | `controls` · 「保存备注」成功及库外保存失败重试 |
| **Input** · [HeroUI input](../../src/components/index.ts) | 原生插入光标，聚焦时边界变化，可输入、只读或禁用。 | `controls` · 城市输入、命名字段及注册表示例 |
| **Label** · [HeroUI label](../../src/components/index.ts) | 标题提供可访问名称与点击目标。避免标签和控件分别移动。 | `controls` · 备注、城市、组标题按名称定位 |
| **ListBox** · [HeroUI list-box](../../src/components/index.ts) | 当前选项有选中反馈，键盘移动后可提交且关闭菜单。 | `controls` · 城市、强调色和焦点恢复 |
| **Modal** · [HeroUI modal](../../src/components/index.ts) | 中置表面与遮罩进退。关闭过程中遮罩单向衰减。 | `default-modal` · 深色表单、确认与取消、退场逐帧 |
| **Popover** · [HeroUI popover](../../src/components/index.ts) | 锚定触发按钮，内容和触发器可分别操作。关闭还焦。 | `default-popover` · 卡片浮层选色、再次打开 |
| **ProgressBar** · [HeroUI progress-bar](../../src/components/index.ts) | 条宽随实际值增减。减少动效立即交付目标百分比。 | `controls` · 75% 与 25%、取样进度宽度和语义值 |
| **Radio** · [HeroUI radio](../../src/components/index.ts) | 单选圆点和选中态一致，禁用项不能被键盘选中。 | `controls` · 方向键切换输出质量 |
| **RadioGroup** · [HeroUI radio-group](../../src/components/index.ts) | 共享组名和一个选中值。组容器不额外移动。 | `controls` · 从原图切到预览、跳过不可用项 |
| **Select** · [HeroUI select](../../src/components/index.ts) | 触发器、弹出列表与选择指示协同。关闭后显示已选标签。 | `default-select` · 键盘打开、选择、Esc |
| **Separator** · [HeroUI separator](../../src/components/index.ts) | 分隔内容组，明暗均为静态细线。交互反馈留给邻近控件。 | `controls` · 控件页浅深、窄窗排版 |
| **Skeleton** · [HeroUI skeleton](../../src/components/index.ts) | 封面和文字占位保留几何。正常扫光、减少动效后静止。 | `default-skeleton` · 补齐公开映射、修正可复制示例的显式主题、复验形状与循环 |
| **Slider** · [HeroUI slider](../../src/components/index.ts) | 轨道填充与数值方向一致，拖动跟手、键盘逐步改变。 | `default-slider` · 音量和亮度，鼠标、模拟触控和方向键 |
| **Spinner** · [HeroUI spinner](../../src/components/index.ts) | 等待时显示，结束后换成结果。系统或应用减少动效时保留等待意义。 | `default-buttons` · 等待按钮、750ms 循环和两种减少动效偏好 |
| **Switch** · [HeroUI switch](../../src/components/index.ts) | 启用/关闭靠位置和颜色共同提示。禁用项保留其值。 | `default-selection` · 桌面通知，键盘和点击 |
| **Tabs** · [HeroUI tabs](../../src/components/index.ts) | 指示器和受控内容随所选页签变化。区分操作与静态标签。 | `default-tabs` · 最近/浏览/收藏及阅读面板选项 |
| **TextArea** · [HeroUI textarea](../../src/components/index.ts) | 多行文本可以清空和补回，保持标签与校验关联。 | `controls` · 真实改备注、禁用空值提交 |
| **TextField** · [HeroUI textfield](../../src/components/index.ts) | 以字段状态驱动子控件，不把错误提示放进占位符。 | `controls` · 必填文本、保存、校验恢复 |
| **Tooltip** · [HeroUI tooltip](../../src/components/index.ts) | 悬停或键盘聚焦显示说明，移焦后关闭。 | `controls` · 保存备注、图库提示与键盘 |
| **TooltipGroup** · [tooltip-group](../../src/components/tooltip-group.tsx) | 相邻触发器交接同一气泡。位置随实际目标移动。 | `default-popover` · 悬停相邻操作、键盘换目标、失焦收起 |
| **Field** · [fields](../../src/components/fields.tsx) | 输入、只读与错误显示走同一组字段间距。 | `default-fields` · 创建者只读、清空名称校验与恢复 |
| **FieldGroup** · [field-group](../../src/components/field-group.tsx) | 用 fieldset 与 legend 命名一组字段，边缘和标题稳定。 | `default-fields` · 项目资料组、复制最小用法 |
| **DialogPanel** · [dialog-panel](../../src/components/dialog-panel.tsx) | 受控弹窗和右抽屉共享字段，可关闭后立刻重开并回焦。 | `default-cover-sample` · 影集表单、滚动和两个形态的进退 |
| **ToggleField** · [fields](../../src/components/fields.tsx) | 标签可激活开关。文案与值绑定，共用组内行高。 | `default-selection` · 桌面通知、禁用组合、标签点击 |
| **SelectField** · [fields](../../src/components/fields.tsx) | 受控键值与可见标签匹配。选择以指示器和文本同时反馈。 | `default-select` · 强调色选择、资料类型筛选 |
| **FocusSearch** · [search](../../src/components/search.tsx) | 羽化开口包围输入与结果，候选列表朝结果出现，退出保留末帧。 | `inline-and-global` · 上下键、回选、Esc、IME、拖滚。库外大候选测试 |
| **SpotlightSearch** · [search](../../src/components/search.tsx) | 原生模态搜索窗，输入换行与结果高度过渡。退出和快速重开保留焦点。 | `inline-and-global` · 快捷键、查询、触摸与 Esc，选中回传原对象 |
| **SearchInput** · [fields](../../src/components/fields.tsx) | 输入可清除，空状态可恢复。操作归属于搜索框和清除按钮。 | `list` · 资料筛选、清除、重试后的焦点 |
| **Panel** · [display](../../src/components/display.tsx) | 命名 section 内的标题、正文和操作层级一致，面板无需独立动画。 | `settings` · 设置与项目资料、窄窗宽度 |
| **SettingRow** · [display](../../src/components/display.tsx) | 左侧说明与右侧控件关联。窄窗仍能找到和编辑对应字段。 | `settings` · 注册表实际安装、修改与重置名称 |
| **StatusBadge** · [display](../../src/components/display.tsx) | 不同状态同时显示文字和色点。状态标签无需循环。 | `default-feedback` · 五种 tone、保存前后的文字 |
| **Notice** · [display](../../src/components/display.tsx) | 成功、警告和失败使用对应图标/文字。错误进入 alert。 | `default-feedback` · 反馈卡切换、真实请求 503 后重试 |
| **EmptyState** · [display](../../src/components/display.tsx) | 空集合与搜索无匹配各有明确文案和可操作的恢复路径。 | `list` · 空数组、无匹配及清除筛选 |
| **PageHeader** · [display](../../src/components/display.tsx) | 页面标题、说明和操作保持阅读顺序。避免标题自身重复入场。 | `list` · 资料列表和设置页、窄窗 |
| **Theme** · [theme](../../src/theme.tsx) | 明暗、强调色、密度和减少动效传递给子树与浮层。 | `controls` · 16 组主题、系统与显式覆盖、主题切换 |
| **useTheme** · [theme](../../src/theme.tsx) | 返回当前模式、强调色、密度和动效偏好。 | `controls` · 真实组件读取并输出主题状态 |
| **useThemeContainer** · [theme](../../src/theme.tsx) | 实际取得当前主题的浮层宿主，保持主题和焦点范围。 | `controls` · 主题探针、默认弹层和深色表单 |

### 液态玻璃 · 15 项

公开导入为 `@ethengod/ui/glass`。

| 导出与实现 | 视觉、状态与动效 | 实测入口与范围 |
| --- | --- | --- |
| **GlassTheme** · [glass](../../src/glass/glass.tsx) | 深浅模式和静态材质传递到子树，按能力加载镜片。 | `glass-glass-surface` · 系统/应用减少动效、effects=false、强制颜色、卸载 |
| **GlassButton** · [controls](../../src/glass/controls.tsx) | 轮廓、主操作和禁用的透色层次有别，等待期间保留可用文案。 | `glass-glass-buttons` · 按下、待定、完成、禁用和键盘 |
| **GlassField** · [controls](../../src/glass/controls.tsx) | 透色底板和文本分层，焦点、错误、只读保持标签可见。 | `glass-glass-fields` · 浏览器输入、清空校验、手册和主题切换 |
| **GlassSelect** · [controls](../../src/glass/controls.tsx) | 保留原生 select 语义。支持时增强 picker，选中强调和移焦描边独立。 | `glass-glass-select` · 长/短菜单、Esc 层级、Firefox 原生选择及 FormData |
| **GlassSwitch** · [controls](../../src/glass/controls.tsx) | 镜片与轨道渐变按开关两向行进，拖动取消和重抓保留选值。 | `glass-glass-switch` · 轨道、文字、折返、锁定、键盘、表单值 |
| **GlassSlider** · [slider](../../src/glass/slider.tsx) | 轨道按下后从当前画面接管，镜片和光条随方向连续变化。 | `glass-glass-slider` · 点轨、停顿后起拖、快速来回、键盘与表单值 |
| **GlassSegmented** · [controls](../../src/glass/controls.tsx) | 单个镜片在实际选项之间旅行，禁用项不接收选择。 | `glass-glass-segmented` · 日/周/月、禁用中项与方向键 |
| **GlassDialog** · [controls](../../src/glass/controls.tsx) | 中置窗和四边留空的圆角 sheet 都保留材质直到退出。 | `glass-glass-dialog` · 真实输入、热重开、触控和库外双层显式 portal 逐层回焦 |
| **GlassTooltipGroup** · [controls](../../src/glass/controls.tsx) | 相邻悬停气泡共享材质和位置交接，键盘说明跟随目标。 | `glass` · 两相邻触发器、切换和关闭 |
| **GlassTooltip** · [controls](../../src/glass/controls.tsx) | 图标有独立说明，悬停、聚焦、模糊和重开的状态可区分。 | `glass-glass-tooltip` · 键盘移焦、撤销、深色浮层 |
| **GlassFocusSearch** · [search](../../src/glass/search.tsx) | 借用同一套搜索状态，菜单保留玻璃材质与边缘。 | `glass-inline-and-global` · 输入法、回选、拖滚、减少动效及库外大候选 |
| **GlassSpotlightSearch** · [search](../../src/glass/search.tsx) | 原生 dialog 上的玻璃表面和正文共同退出。支持快捷键和回焦。 | `glass-inline-and-global` · 全局搜索、选择原对象、触摸和键盘 |
| **GlassSkeleton** · [skeleton](../../src/glass/skeleton.tsx) | 缩略图和信息条使用相同的玻璃底色。减少动效后保留占位轮廓。 | `glass-glass-skeleton` · 补齐公开覆盖、几何检查、装饰 aria-hidden 和停止扫光 |
| **GlassSurface** · [glass](../../src/glass/glass.tsx) | 镜片、内边缘和内容随同一画面。静态材质仍有可读底板。 | `glass-glass-surface` · 图片背景、深浅主题、effects=false、合入 #21 后的内容形变 |
| **GlassSelection** · [glass](../../src/glass/glass.tsx) | 仅绘制选中层，语义交给使用它的 radio/segmented。 | `glass-glass-segmented` · 分段两向移动、切换中重定向、减少动效 |

### 按需动效 · 7 项

公开导入为 `@ethengod/ui/motion`。

| 导出与实现 | 视觉、状态与动效 | 实测入口与范围 |
| --- | --- | --- |
| **MotionProvider** · [provider](../../src/motion/provider.tsx) | 汇总应用与系统偏好，设置状态切换后子级可用。 | `motion` · 常规、系统 reduce 与应用强制 reduce |
| **useReducedMotionPreference** · [provider](../../src/motion/provider.tsx) | 通过当前上下文和系统偏好返回实际布尔值。 | `motion` · 导出版数页输出「常规动态/减少动态」 |
| **Reveal** · [reveal](../../src/motion/reveal.tsx) | 可视时由偏移和透明度进入。减少动效直接显示内容。 | `motion` · 滚入视口、正常与减少动效帧 |
| **StaggerList** · [reveal](../../src/motion/reveal.tsx) | 子项依序入场并限制总延迟。带键行互换时位置跟随。 | `motion` · 交换前两项、减少动效下原位显示 |
| **AnimatedNumber** · [animated-number](../../src/motion/animated-number.tsx) | 数值向目标插值。可访问文本直接给最终数值。 | `motion` · 生成下一版、连续操作、减少动效 |
| **ContentTransition** · [content-transition](../../src/motion/content-transition.tsx) | 新内容即时可用，退出项隔离输入。快速连续切换采用最新键。 | `motion` · 版本切换、中断、旧项 inert |
| **BorderBeam** · [border-beam](../../src/motion/border-beam.tsx) | 装饰光沿边界移动，视口外或减少动效时停。不承担状态信息。 | `motion` · 两处相位的实际像素与关闭帧、隐藏/卸载 |

### 分栏 · 3 项

公开导入为 `@ethengod/ui/layout`。

| 导出与实现 | 视觉、状态与动效 | 实测入口与范围 |
| --- | --- | --- |
| **ResizablePanelGroup** · [index](../../src/layout/index.tsx) | 按指定方向组合两个面板，布局随拖动连续改变。 | `default-resizable` · 真实分栏、独立手册、初始高度 |
| **ResizablePanel** · [index](../../src/layout/index.tsx) | 同一分栏内尺寸此消彼长，内容保持原结构。 | `default-resizable` · 左右面板宽度、键盘改变百分比 |
| **ResizableHandle** · [index](../../src/layout/index.tsx) | 有名字的 separator 可拖动和用键盘调整，显示握柄及焦点。 | `default-resizable` · 指针拖动、ArrowRight、aria-valuenow |

### 页面组合 · 4 项

公开导入为 `@ethengod/ui/recipes`。

| 导出与实现 | 视觉、状态与动效 | 实测入口与范围 |
| --- | --- | --- |
| **AppShell** · [app-shell](../../src/recipes/app-shell.tsx) | 导航响应宽度和当前页面。切换列表、设置后保留可访问的导航。 | `list` · 真实资料页、移动导航、焦点 |
| **SettingsPage** · [settings-page](../../src/recipes/settings-page.tsx) | 未保存、正在保存、失败、已保存的提示和按钮对应业务状态。 | `settings` · 修改、重置、真实请求失败、重试并检查服务端持久值 |
| **DataListPage** · [data-list-page](../../src/recipes/data-list-page.tsx) | 过滤、清空、失败恢复、加载占位和列表重排分别处理。行高按实际内容。 | `list` · 长文件名、重排中断、详情。新数组复用已更新的行时，显示文字与提交值一致 |
| **DetailDrawer** · [detail-drawer](../../src/recipes/detail-drawer.tsx) | 右侧展示当前行及说明，退出后回到原操作。 | `list` · 资料详情、移动窗口、库外编号含前导零 |


## 重放与复核

分别检出表首的视觉兼容基准和性能候选，使用同一份依赖锁文件。以下命令在各自工作目录生成库、生产展厅、离线页与独立示例。

```sh
npm ci
npm run verify
npm run review:build
npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort
```

运行仓内 `npm run test:browser`、`npm run review:examples -- http://127.0.0.1:4184/review/ after` 和 `npm run review:motion -- http://127.0.0.1:4184/ .` 复验相应入口。可从报告配套的证据包直接取出实际测试的两个构建包、文档与同锁消费示例，按包内 README 重跑键盘负载、截图、原生菜单及严格类型检查。每轮耗时会随硬件、浏览器和调度变化。
