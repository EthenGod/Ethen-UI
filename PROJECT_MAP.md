# 项目地图

接手前核对正在运行的展厅与源码提交。[项目交接](HANDOFF.md)

```text
.
├── src/                组件库源码与公共入口
│   ├── collections/   两套风格共用的操作菜单、数据表格、日历和日期选择器
│   ├── components/    默认风格控件、两套风格共用的通知队列与局部滚动
│   ├── glass/         液态玻璃控件、样式和增强运行时
│   ├── layout/        按需使用的分栏
│   ├── motion/        按需使用的动效
│   ├── navigation/    两套风格共用的面包屑、分页与键帽
│   ├── recipes/       默认风格的页面组合
│   ├── search/        两套搜索控件的共享逻辑和样式
│   └── lib/           内部交互与样式工具
├── preview/           展厅源码
│   ├── gallery/       组件预览、阅读示例和筛选，essentials.tsx 共用归档与滚动演示
│   ├── samples/       两套影集封面样板
│   └── shell/         导航、主题、滚动条、接入和浮层
├── registry/          接入规则、设置页和分页列表模板
├── scripts/           构建、检查和复验工具
├── tests/             单测与独立复验示例
├── docs/              长期约定、交接、验证记录与依赖许可
└── .github/workflows/ 拉取请求验证
```

`dist/`、`out/` 和 `artifacts/` 分别是组件库、展厅和验收输出，不是源码目录。

| 路径 | 职责 |
| --- | --- |
| scripts/stage-gallery.mjs | 按构建记录准备两站静态文件并核对实际下载包 |
| src/index.ts、src/components/index.ts | 默认风格公共入口、HeroUI 与默认组合 |
| src/control-styles.css、src/styles.css、preview/controls.css | 默认控件公共样式、完整安装入口与展厅使用的样式范围 |
| src/components/heroui.css、tests/style-entries.test.ts | 默认控件使用的 HeroUI 样式入口与引用检查 |
| src/lib/media.ts、theme-motion.ts | 共享系统偏好订阅、主题减动与集合组件的静态动效判断 |
| src/collections/menu.tsx、menu-press.ts、popup.tsx | 两套菜单的触发、拖动交接、命令与弹层生命周期 |
| src/collections/table.tsx、table-motion.tsx | 列、双向稳定排序与选择，行重排前后测量和动画 |
| src/collections/dates.tsx、date-values.ts、date-grid.tsx、month-grid.ts | 公历日期与本地历法、跨时区的日格与播报、日历层级与月份焦点 |
| src/collections/date-space.ts、date-digits.ts、day-motion.ts、month-title.tsx、month-reveal.ts | 局部坐标、数字淡换、日格、标题与月份切换 |
| src/lib/pointer-boundary.ts、observe-position.ts | 菜单触发器按压边界、布局移动和搜索框跟随的位置检测 |
| src/lib/wheel-step.ts | 日期分段、日历标题与展厅影集的滚轮步进和边界 |
| src/collections/collections.css、src/glass/collection-material.css | 共用几何与玻璃表面，独立玻璃入口为 src/glass/glass.css |
| preview/gallery/collections.tsx、scripts/check-collections.mjs、scripts/collections/ | 三组示例与展厅交互复验，按菜单、表格和日期拆分操作场景 |
| scripts/check-component-performance.mjs、scripts/performance/check-table.mjs、benchmark-args.mjs、renderer-metrics.mjs | 展厅分项性能、生产构建大表对照、参数校验与共用计时口径 |
| scripts/performance/consumer-page.mjs、check-date-edits.mjs、date-edit-fixture.tsx | 共用消费页与配对采样，测量日历或日期框旁输入时的额外渲染 |
| scripts/performance/check-menu-refresh.mjs、menu-refresh-fixture.tsx | 下拉与右键菜单展开、刷新、改名及关闭的配对测量，逐帧核对焦点命令 |
| scripts/performance/check-bulk-motion.mjs | 分引擎核对批量选择时近处和远处的勾选动效，以及滚到末行后的再次操作 |
| scripts/performance/check-sort-motion.mjs、sort-response.mjs、sort-paint.mjs | 拆分静止和动画中途的排序响应，单独检查浏览器合成帧 |
| tests/collections/ | 按菜单、表格和日期拆分两套公开入口的行为测试 |
| scripts/performance/check-overlay-retention.mjs | 展厅菜单与日期弹层反复开关、风格切换后的节点和监听器计数 |
| scripts/performance/check-gallery-resize.mjs、check-picker-style.mjs | 快速换列的帧间隔、原生选单关闭后的后续交互和样式重算 |
| scripts/performance/check-essentials-motion.mjs、check-toast-refresh.mjs | 长短文本重排、调整角拖动、两档动效的通知触控和队列更新 |
| scripts/performance/check-loading-stream.mjs | 流式追加骨架，分开测量主线程开销与动画枚举次数 |
| scripts/performance/check-replacement.mjs、replace-fixture.tsx | 消费项目在勾选、悬停、按下途中换页，检查卸载控件是否仍被引用 |
| scripts/check-essentials.mjs、scripts/check-installed-controls.mjs | 两套展厅与独立安装后的表单、通知、浮层和滚动复验 |
| src/components/textarea.tsx、textarea-meter.tsx、textarea-frame.tsx、textarea-reflow.ts、textarea.css | 默认多行输入和两套风格共享的计数、换行过渡、滚动位置、细滚动条与调整柄 |
| src/lib/text-reflow.ts、preview/shell/text-reflow.ts | 阅读示例与多行输入共用的换行测量和文字过渡，展厅独立管理阅读区观察器 |
| src/components/toast-host.tsx、toast-swipe.ts、toast-scroll.ts、toast-history.tsx、toast.tsx、toast.css、src/glass/toast.tsx | 两套通知提供器、共享队列、堆叠交互和可选的只读记录 |
| src/components/scroll-area.tsx、scroll-area.css | 两套局部滚动区域、方向和滚动条 |
| src/glass/fields.tsx、collection-material.css | 原生多行输入、字段提示与复选框。输入框、计数与独立滚动区域的玻璃材质在 `src/glass/adapters.css` |
| src/glass/tabs.tsx、popover.tsx、src/collections/popup.tsx | 玻璃标签页、编辑浮层与共用的弹层生命周期 |
| src/components/button.tsx、src/lib/button-actions.ts、src/lib/form-activation.tsx | 默认按钮入口、两套按钮的插槽与松手回调、空格触发表单的处理 |
| src/components/collection-popover.tsx、src/lib/overlay-input.tsx、overlay-exit.ts、detached-transitions.ts | 浮层的关闭、动画中断、重开、焦点与滚动 |
| src/components/tooltip.tsx、tooltip-group.tsx、tooltip-focus.tsx、tooltip-placement.ts、tooltip-target.ts | 两套提示的键盘滚动、相邻交接与定位 |
| src/search/choice.ts、inline.tsx、spotlight.tsx、spotlight-results.tsx | 两套搜索入口的选择、滚动与更新 |
| src/components/tabs.tsx、tabs.css、accordion.tsx | 页签行程、溢出与可中断的折叠 |
| src/glass/lens-spring.ts、switch-wash.js、surface-changes.js | 玻璃控件的弹簧、开关背景与表体内移动行的识别 |
| src/components/fields.tsx | 默认字段、选择、开关与搜索 |
| src/components/display.tsx | 默认面板、设置行、状态与空内容 |
| src/theme.tsx、src/theme.css | 默认主题、偏好与浮层作用域 |
| src/styles.css | 默认和按需技术组件的 CSS 构建入口 |
| src/glass/index.ts | 液态玻璃风格公共入口 |
| src/glass/glass.tsx | 玻璃主题、浮层容器、表面与选中层 |
| src/glass/controls.tsx、src/glass/slider.tsx | 玻璃输入控件、浮层与滑块 |
| src/glass/overlay-lifecycle.ts | 等待真实进入/退出动画，持有滚动锁到卸载 |
| src/glass/glass.css、material.css、glass-runtime.js | 玻璃样式入口、材质与可选运行时 |
| src/glass/glass-raster.js、normal-maps.js | 折射曲线和栅格计算、同一文档内法线图复用与释放 |
| src/glass/glass-media.js | 同一文档复用玻璃偏好查询，分离同步读取与变化通知 |
| src/glass/pointer-moves.js | 同一文档内的捕获与冒泡分发、跨主题菜单拖动命中和释放 |
| src/glass/SOURCES.md | 原库固定来源、迁移与适配记录 |
| src/layout/ | 默认分栏适配 |
| src/recipes/ | 默认风格的完整页面组合 |
| src/primitives/、src/icons/ | 共享语义控件、独立图标与样式 |
| src/layout/sizes.ts | 分栏尺寸解析、约束分配与邻接面板调整 |
| scripts/build-core.mjs、scripts/check-core.mjs | 核心包构建、独立安装与来源检查 |
| tests/design/foundations.tsx、scripts/check-foundations.mjs | 两套影集工作区与浏览器复验 |
| src/motion/ | 按需动效、来源与许可证 |
| preview/main.tsx、preview/preview.css | 两套风格的展厅入口、搜索、预览与代码 |
| preview/shell/ | 两套真实组件驱动的导航、搜索、卡片与浮层；玻璃整页材质 |
| preview/gallery/ | 两套组件卡、阅读首屏及共享类型。验收清单见 scripts/gallery-inventory.mjs |
| preview/samples/ | 本地“影集封面”双风格评审页、照片、可复制表单和浮层 |
| preview/shell/inspector-portals.tsx | 展厅详情与内层示例共用的 Portal 容器 |
| preview/gallery/reading.tsx、reading-glass.tsx、reading.css | 默认与玻璃展厅的首屏试用和实时排版稿 |
| src/components/field-group.tsx、dialog-panel.tsx | 公开的默认表单分组和受控弹窗、抽屉 |
| src/components/drawer.tsx | 默认受控抽屉的拖动取消、退场与重开适配 |
| tests/design/、scripts/build-design-review.mjs | `/review/` 独立巡检入口、消费示例与页面组合 |
| scripts/check-gallery-motion.mjs、scripts/design-motion-replay.mjs | 组件与样板动效检查，前后录像和播放器 |
| scripts/catalog-data.mjs、docs/catalog.schema.json | 风格、用途、入口、状态与来源的机器契约 |
| catalog.json | 生成后的公共导出索引，含 default / glass 两套 library |
| registry/ | AI 规则、设置页和分页列表接入模板 |
| tests/、scripts/ | 行为、构建、目录、消费项目与浏览器验证 |
| scripts/check-examples.mjs | 从实际展厅和 README 提取代码，对 dist 声明严格检查 |
| scripts/build-preview-downloads.mjs | 由当前构建生成消费 tar 与下载文档 |
| HANDOFF.md、docs/handoff/ | 项目现状、版本、未完成问题与接续任务 |
| docs/MAINTENANCE.md | API、主题、浮层、来源与目录的长期维护约定 |
| VALIDATION.md、docs/verification/ | 按源码记录的工程、视觉走查与浏览器结果 |
| docs/licenses/ | 依赖与改编代码的许可声明 |

修改公开 API 时同步类型、目录、手册和消费样例。
