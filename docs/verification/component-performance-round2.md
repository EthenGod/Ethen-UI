# 组件性能复验：第二轮

工作基线是合并前的命名清理和首轮玻璃优化，树为 `19ac3c13d08a04bd6966f9cf104255dae98fceb1`。对照相同生产构建、浏览器、窗口、主题和操作。10 倍是优化目标，不是对每个控件、每种数据或整库的承诺。

## 分项结果

| 场景 | 基线 → 候选 | 说明 |
| --- | --- | --- |
| 默认全局搜索，1,500 项，40 次方向键 | 脚本 932 → 92 ms；渲染线程任务 1,079 → 143 ms | 三组配对中位数。脚本约 10.1×，含其他工作约 7.6×。 |
| 玻璃全局搜索，同一工作负载 | 脚本 875 → 78 ms；渲染线程任务 1,046 → 154 ms | 三组配对中位数，分别约 11.2×、6.8×。 |
| 数据列表，5,000 项中先筛中 10% | 查询文本读取 5,000 → 500；同步更新中位数 6.1–8.1 → 2.8–3.9 ms | 10× 指文本读取次数，不是总体延迟。有效查询匹配 167 项，顺序和内容逐条一致。 |
| 一页挂载 120 个边框光束 | 观察器 120 → 1；可见性监听 120 → 1 | 滚动进出、减少动效、隐藏后恢复及卸载回收通过。这是资源数量，不是帧率。 |
| 默认下拉，生产消费页连续受控更新 | 128 项 7.19 → 2.90 ms；512 项 10.61 → 3.55 ms | 最终默认入口版本的配对中位数；开闭截图相同，选项、禁用、键盘、焦点和表单值通过。 |
| 默认入口，Node 冷 ESM 导入 | 1,843 → 1,480 个模块请求 | 依赖子入口专项，不是浏览器下载大小。 |
| 玻璃弹窗折射图 | 栅格 6.2 → 0.9 ms；含 PNG 8.9 → 3.2 ms | 只计纹理，不是用户打开弹窗的延迟。 |
| 玻璃抽屉折射图 | 栅格 6.5 → 1.1 ms；含 PNG 8.3 → 3.4 ms | 合成栅格对照。 |
| 按钮、长条矩形、开关拇指规格的折射图 | 1.5 → 0.4、2.3 → 0.4、0.9 → 0.2 ms | 固定几何的栅格探针；长条是代表规格，不是玻璃输入框的整控件测试。 |
| 暗色 2× 像素密度首次高光 | 60.6 → 39.1 ms | 两色、12 档像素密度共 24 种输入逐字节对照。低密度波动，不报提速。 |
| 64 个玻璃滑块空闲 | 每种窗口指针监听 64 → 0 | 按住仅活动实例挂载，释放后回收。拖拽中的取样保持。 |
| 玻璃分段，32 项、60 次标签更新 | 尺寸观察重注册 1,920 → 0 | 复用仍存在的目标，整体耗时未测出稳定变化。 |
| 玻璃浮层有活动动画时打开再关闭 | 回退时长读取 4 → 0 | 真实动画仍决定退出，没动画时保留原时长回退。 |
| 玻璃骨架，无附加 class 的首次服务端渲染 | 12.17 → 2.05 ms | 七对冷进程中位数；HTML 相同，自定义样式仍走原合并。不代表浏览器首屏。 |
| 120 个数字更新，减少动效模式 | 格式化 600 → 480 次 | 可见数字、辅助技术文本和格式一致。 |

全局搜索只重绘选中状态改变的结果行，保留原键盘、指针、搜索结果和焦点。25 项时同样实测，但耗时较小，不能用大列表的倍数替代。两种规模的最终状态均可键盘选择、关闭并还焦。静态截图四组中两组像素全等，另外两组各有 14 或 18 个像素不同，最大通道差 14（8 位）。

## 目录覆盖

- 默认 31 个基础控件：30 个继续直接重导出相同的依赖控件对象，改用依赖的公开子入口，避免冷载不使用的组件。Drawer 仍使用原抓取和焦点逻辑，只缩窄依赖导入。
- 默认 15 个组合：SelectField 与 SpotlightSearch 减少列表更新；Field、FieldGroup、DialogPanel、ToggleField、FocusSearch、SearchInput、Panel、SettingRow、StatusBadge、Notice、EmptyState、PageHeader、TooltipGroup 检查接口、事件和渲染，保留原行为。Theme、useTheme、useThemeContainer 仍共享既有平台偏好；Portal 宿主身份不变。
- 配方、分栏、动效：DataListPage、AnimatedNumber、BorderBeam 作定量对照；AppShell、SettingsPage、DetailDrawer、ResizablePanelGroup、ResizablePanel、ResizableHandle、MotionProvider、useReducedMotionPreference、Reveal、StaggerList、ContentTransition 保持既有分层及动效。
- 15 个玻璃导出：GlassSlider、GlassSegmented、GlassDialog、GlassSwitch、GlassSpotlightSearch 及共用材质路径有专项；GlassTheme、GlassButton、GlassField、GlassSelect、GlassTooltipGroup、GlassTooltip、GlassFocusSearch、GlassSkeleton、GlassSurface、GlassSelection 复核其路径或组合关系，不把共享路径的数字编造成单控件总耗时。玻璃材质探针覆盖 96 种几何，328 张 PNG 相同；生产入口继续核对交互。

## 复验方法

运行两套生产预览后，按真实展厅的每一张组件卡和内联／全局搜索执行状态检查。记录 Chromium 渲染线程累计工作量，而非 GPU 时间或用户输入到显示的延迟。GlassDialog 的两种形态分别测量。薄再导出不另包一层；改写依赖的实现会增加兼容风险。

```sh
node scripts/check-component-performance.mjs http://127.0.0.1:4184/ http://127.0.0.1:4185/ 3
```

以系统减少动效设置实测时，24 张展厅组件卡的静止截图逐像素相同；同轮也通过了两种搜索和每张卡的真实交互。可设置 `ETHEN_PERF_SCREENSHOTS` 复测。不要混用两种动效设置的耗时。

复现全局搜索大列表时，把 `scripts/performance/spotlight-fixture.html` 和同目录的 TSX 文件放在两份源码的相同位置。分别执行以下命令并以 HTTP 目录服务提供 `artifacts/spotlight-perf`。将两份 HTML 的 URL 传给 `node scripts/performance/check-spotlight.mjs BASELINE_URL CANDIDATE_URL 3`。脚本在正常键盘链路核对选项、选择和还焦，以系统减少动效隔离结果行耗时。

```sh
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'artifacts/spotlight-perf',rollupOptions:{input:'scripts/performance/spotlight-fixture.html'}}})"
```

云端 Chromium 159 测试不代表 Windows GPU、Safari 或触屏实机。无需改变效果却无法得到可靠收益的路径保持原样。
