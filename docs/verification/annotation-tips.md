# Vibe Design Tips 逐项复核

2026-12-02 逐篇核对了 Kubai 官网当日的 001–027，并阅读本机 kubai-design-tips 对应的适用与跳过条件。基线为私有展厅 v5 对应的 `1323bb5`，候选源码为本表所在修订。以下判断针对默认、液态玻璃两个组件目录及影集样板。[官网目录](https://vibedesign.tips/zh/)

| 条目 | 结论 | 对应场景和依据 |
| --- | --- | --- |
| 001 按钮的按压层级 | 已做到 | 默认「按钮」以位移和底色区分按下、主要、次要与禁用。玻璃按钮沿用 Desktop UI Kit 的镜片回弹。五层实体键帽会改变这两套按钮的材质。 [原文](https://vibedesign.tips/zh/001-skeuomorphic-buttons/) |
| 002 级联菜单 | 不适用 | 「正文字号」、封面画幅和导出画质都是单层选择器，无需从父菜单斜向移入子菜单，也无需悬停切换延时。 [原文](https://vibedesign.tips/zh/002-cascade-menu/) |
| 003 字符与抖色滤镜 | 不适用 | 影集展示同一张 NASA 实拍图，标题与画幅是编辑对象。对照片加字符采样或降色会改变样张内容。 [原文](https://vibedesign.tips/zh/003-ascii-dither/) |
| 004 嵌套圆角 | 本轮改进 | 默认「正文字号」在 1080px 鼠标环境中从 130px 收至 110px，外框圆角 10px、内行 6px。在 390px 触控模拟中从 154px 收至 146px，每行仍有 44px。多行选项与玻璃镜片分别核对。 [原文](https://vibedesign.tips/zh/004-continuous-corners/) |
| 005 拖拽排序 | 不适用 | 目录按组件类别与关键词筛选。可调整分栏拖的是列宽。两处都没有插入位置，也不改变卡片存储顺序。 [原文](https://vibedesign.tips/zh/005-drag-ripple/) |
| 006 翻书卡片 | 不适用 | 影集页编辑一张封面，点击「预览封面」查看结果。悬停翻页会遮住正在编辑和比较的画幅。 [原文](https://vibedesign.tips/zh/006-book-cards/) |
| 007 中英文与变化数字 | 已做到 | 文档语言为 zh-CN。在 320px 输入中英数字长标题后打开阅读预览，根文档滚动宽 305px，两套计数的计算样式均为 tabular-nums。阅读正文保留用户指定字号。 [原文](https://vibedesign.tips/zh/007-type-switches/) |
| 008 Wiki 阅读导航 | 不适用 | 展厅是可操作的组件目录，接入说明在抽屉中并提供 Markdown 下载。它没有需要跨章浏览的 Wiki 正文或多级目录。 [原文](https://vibedesign.tips/zh/008-wiki-layout/) |
| 009 浮层的用途 | 已做到 | 两套阅读预览都能用 Esc 关闭并回到触发按钮。字号在锚定选择器内修改，版面草稿在抽屉内调整后应用。轻量提示只承载文字。 [原文](https://vibedesign.tips/zh/009-overlays/) |
| 010 液态玻璃材质 | 本轮改进 | 玻璃阅读大外框和组件卡仍引用活的 SVG 位移滤镜。对照蓝灰、海蓝、银灰的深浅色截图与同场小控件，校准大面板边缘。默认风格保留已有表面。 [原文](https://vibedesign.tips/zh/010-liquid-glass/) |
| 011 曲线与节奏 | 已做到 | 常规浮层采用项目定义的 250ms 入场和 200ms 退场。玻璃菜单退出计时实测 0.2s，减少动效时为 0s。分段指示短移，镜片拖动释放后再回弹。 [原文](https://vibedesign.tips/zh/011-easing-curves/) |
| 012 对话气泡 | 不适用 | 站内没有消息串、流式回复或删除消息。表单错误和操作回执在字段或触发处显示。 [原文](https://vibedesign.tips/zh/012-message-bubbles/) |
| 013 冲击波光效 | 不适用 | 预览和复制都是高频操作。整页扩散光环会遮住阅读与对照，展厅没有需要这类强调的助手唤起入口。 [原文](https://vibedesign.tips/zh/013-shockwave-glow/) |
| 014 删除卡片动画 | 不适用 | 两套目录的卡片可以筛掉再恢复，没有销毁记录或批量删除的操作。过滤过程保留与数据相符的位移。 [原文](https://vibedesign.tips/zh/014-card-delete/) |
| 015 切换连续性 | 已做到 | 两风格筛选恢复分别在宽、窄、矮及减少动效条件下取 0–160ms 五个时刻。占用卡位的位移限于 16px，各时刻的周边控件均可命中。 [原文](https://vibedesign.tips/zh/015-ui-continuity/) |
| 016 结果回执与待处理错误 | 本轮改进 | 「接入项目」复制被拒时，v5 两套的手动复制提示均在 2.75 秒后消失。候选在两套展厅和两个样板的代码区均保留补救方式。成功提示仍显示 2.4 秒，乱序返回时只展示最近一次操作的结果。 [原文](https://vibedesign.tips/zh/016-toast-or-notification/) |
| 017 等待状态 | 已做到 | 两套影集切到「等待」后，同一提交按钮显示「准备预览」，此时按 Enter 不开弹窗。切回「正常」即可预览并回焦。可复用的 DataListPage 另有按行高占位的骨架和就地重试。 [原文](https://vibedesign.tips/zh/017-loading-states/) |
| 018 可翻转镭射卡 | 不适用 | 展厅卡内有输入框、拖柄、开关和链接。整卡悬停倾斜或点击翻面会与这些控件争用输入。 [原文](https://vibedesign.tips/zh/018-holo-card/) |
| 019 滚动叙事卡片 | 不适用 | 每张卡可单独操作。桌面与窄窗均沿文档纵向滚动，用户能直接到达目标控件。无需强制逐张翻屏。 [原文](https://vibedesign.tips/zh/019-scroll-cards/) |
| 020 选择控件与状态 | 本轮改进 | 默认「开发」按空格后可与「设计」同时选中，「只读」仍禁用。两套的署名开关和字号选择分别保留二元、单选语义。按 Ethen 的标注，菜单选项用底色和文字区分选中。 [原文](https://vibedesign.tips/zh/020-choice-controls/) |
| 021 环形卡片 | 不适用 | 两套组件按类别查找，影集仅有一张样张，没有需从环形陈列中选取的多件作品。 [原文](https://vibedesign.tips/zh/021-ring-cards/) |
| 022 空状态与恢复 | 已做到 | 对两套目录输入无匹配关键词，显示「没有找到组件」。点击「清空搜索」恢复默认 12 张或玻璃 10 张，焦点回到搜索框。 [原文](https://vibedesign.tips/zh/022-empty-states/) |
| 023 移动网页与浏览器边缘 | 本轮改进 | v5 的 theme-color 在深色仍为 #f4f5f7。候选默认深色匹配 #111418，玻璃蓝灰深色匹配 #344970。两套展厅和样板随系统及页面按钮更新。保留两个风格入口和现有离线文件。 [原文](https://vibedesign.tips/zh/023-mobile-web/) |
| 024 生成图片的等待与显影 | 不适用 | 封面使用本地已有的照片。画幅改变后直接重排。没有模型生成、远端出图或需要表示的进度。 [原文](https://vibedesign.tips/zh/024-image-loading/) |
| 025 悬停意图与延时 | 已做到 | 在默认「悬停提示」及玻璃「组件信息」上掠过 60ms，随后 550ms 逐帧观察均没有提示。持续停留则出现对应文字，移开可关闭。 [原文](https://vibedesign.tips/zh/025-hover-timing/) |
| 026 浮层碰撞与空间 | 已做到 | 320×340 阅读区把字号触发器放在距顶 145px 和 240px 的位置，两套菜单分别向下和向上展开，三行完整可见。矮窗标题栏随页面滚出，玻璃抽屉四角留空。 [原文](https://vibedesign.tips/zh/026-overlay-avoidance/) |
| 027 入场弹性与顺序 | 已做到 | 在实际玻璃字号控件中补入长列表测试数据，向上、向下展开后滚动，使焦点选项离开可视区。Esc 仍沿靠近触发器的一边收回，立即按空格可重新打开。减少动效保留同一条键盘路径。 [原文](https://vibedesign.tips/zh/027-elastic-entrances/) |

## 核对位置

- 目录筛选、卡片和焦点恢复见 [CollectionBrowser](../../preview/gallery/cards.tsx)。表单、菜单、开关和反馈演示见 [默认组件](../../preview/gallery/foundation.tsx) 和 [玻璃组件](../../preview/gallery/glass-collection.tsx)。
- 影集等待、预览和源码抽屉见 [样板布局](../../preview/samples/layout.tsx)。列表骨架、无结果与载入错误见 [DataListPage](../../src/recipes/data-list-page.tsx)。
- 复制回执见 [CopyCode](../../preview/shell/shared.tsx)。浏览器主题色来自 [入口](../../index.html) 与 [展厅偏好](../../preview/shell/preferences.ts)，作用域限于展厅和样板。

## 实测范围

10 项已做到，5 项本轮改进，12 项因缺少相应任务而不适用。目录与样板的生产构建和离线 HTML 均经过 Windows Chrome 158 验证。320×700 下用触控模拟、键盘及减少动效复查了常用输入和反馈。浏览器剪贴板使用隔离替身，覆盖拒绝、成功和两种交错返回次序。[复制与主题回归](../../scripts/check-preview-feedback.mjs)

玻璃三种背景的深浅色均有对照。另在 Chromium 模拟减少透明度及强制配色，核对视口与主题色元数据。首屏加载色在阻断外部应用脚本后单独读回。筛选首尾帧、命中位置与玻璃长菜单快速折返有独立回归。九个标注的同尺寸截图由同一脚本采集。[动效回归](../../scripts/check-annotation-motion.mjs) · [截图采集](../../scripts/capture-annotations.mjs)

手机 Safari 工具栏的实际取色、真机手势和屏幕阅读器朗读均未实测。这里关于浏览器边缘的结论仅涉及页面像素与浏览器能读取的主题色值。
