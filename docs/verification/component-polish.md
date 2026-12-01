# 组件状态与浮层细修

在本机 `work/gallery-controls` 上从 `7a90699` 的默认、玻璃展厅检查了 22 张实物卡。对照页收录这次改动涉及的 16 种状态，每种都有 1280×900、320×700 的浅色和深色原图。两边使用同一版 Chrome、同一裁切区域和 1 倍像素密度。可点击图片看原始大小。[本机对照页](http://127.0.0.1:4184/component-polish/)

| 实物 | 复核结果 |
| --- | --- |
| 默认选择与反馈 | 禁用开关文字对比度从浅色 1.66、深色 2.16 升到 4.56、6.63。成功、提醒、错误提示的图标与同类徽标采用同一前景色，浅色图标对比度分别从 2.09、1.95、3.29 升到 5.92、6.00、7.07。另在独立控件页检查了四种强调色。 |
| 默认水平滑块 | 修正内填充在轨道起点留下的圆弧缺口。检查了两种配色和双向文本下的起点、中点、终点，以及按键和拖动。 |
| 玻璃表单 | 输入、选择、分段和滑块标签采用 14px/20px，帮助与错误提示为 12px。禁用标签使用次要文字色，只读标签保留正常层级。320px 深色回读覆盖三个壁纸背景和封面表单，共 123 处文字，最低对比度为 4.88。 |
| 弹窗、抽屉与触发按钮 | 两套关闭图标均对齐标题首行，窄窗五类关闭按钮都能在 44×44px 热区的边缘点中。用混合中文和无断点英文长标题检查了换行及按钮相交。去掉展厅中形似按钮的装饰图块，保留实际可点控件。 |

将所有改动合入 4184 后，去掉装饰图块使深色弹窗说明叠在更亮的折射区域上。在蓝灰、海蓝、银灰三个背景中，该行最低对比度分别为 2.90、2.93、2.98。改用玻璃正文色并保留 12px 层级后，三者分别升至约 5.18、5.25、5.29。

默认控件沿用 HeroUI 3.2.8，玻璃沿用 Desktop UI Kit 固定提交 `6e2c8a6` 的材质和折射实现。独立复查从展厅实际打开浮层，操作选项、关闭、立即重开、Escape 与回焦，也检查了矮窗和减少动效。动效、折射与触控均在本机 Chrome 验证。Firefox、Safari 和实体触屏设备待实机复核，外观由 Ethen 查看本地版本后判断。

## 本机复验

1. 在对应源码版本运行 `npm run verify`、`npm run review:build` 和 `npm run test:browser`。启动生产预览后可用 `/?mode=light#default` 或 `/?mode=dark#glass` 切入展厅，离线入口为 `out/Ethen-UI-Preview.html`。
2. 在含本轮截图脚本的目录运行 `node scripts/design-component-polish.mjs before <基线预览网址> 7a90699 <基线源码目录>`。本机交付已保留基线图片，可直接复用。
3. 运行 `node scripts/design-component-polish.mjs after <新版预览网址> <本机提交> <新版源码目录>`，然后运行 `node scripts/design-component-polish.mjs report`。脚本会核对源码提交、预览服务与本机的构建入口、两侧图片尺寸及哈希。报告可从 `out/component-polish/index.html` 或 `artifacts/component-polish/index.html` 打开。
4. 从同一个生产预览运行 `node scripts/design-edge-review.mjs http://127.0.0.1:4184/ after artifacts/component-polish/glass-contrast`。各背景的原图与逐项文字对比度写入该目录的 `after/`。
