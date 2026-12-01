# 展厅动效与交互衔接

本轮回放来自本机源码 `255d6e3` 与 `9be4a14`。两侧均记录了生产入口、浏览器版本、画面尺寸、输入时间和合成帧时间。10 组录像可同步播放、切换 0.25× 速度，也可以逐帧检查。4184 回放和离线报告使用同一批本机录像。[打开动效对照](http://127.0.0.1:4184/motion-review/)

## 改动与实测

| 范围 | 从 `255d6e3` 复现的问题及修正 |
| --- | --- |
| 展厅与详情 | 深色冷启动在脚本到达前绘成白色。现在入口先绘制所选配色。首次点玻璃再点回默认会取消旧选择。在等待期间编辑标题可保留文字选区，打开设置则先完成原面板的退出和回焦。默认详情在 320×700 切换预览与代码时，工具栏原先跳动约 153px，现在位置稳定。 |
| 过滤与换行 | 展厅过滤时保留搜索框的滚动位置，仍在视口内的结果最多平移 16px，160ms 内收稳。默认手风琴按实际内容高度折展，展开中收窄窗口、长文换行或切换另一项都能从当前高度继续。 |
| 默认控件 | Select、Popover 和 Tooltip 原来在入场中关闭会从当前透明度跳回 1，再开始退出。现在滑动和透明度从当前帧转向。Drawer 按面板自身尺寸进出。原先向右拖出 166px 后立即重开，面板会停在指针松开的位置，现在能接着回到初始位置。可在独立示例操作四个方向、拒绝关闭和退场中重开。[试用受控抽屉](http://127.0.0.1:4184/review/?case=controls&drawer=right) |
| 玻璃控件 | 系统或应用减少动效时，受控滑块原来第一次更新后就释放指针。修后持续跟手，中途改变动效偏好也能继续拖动。提示浮层按最终落位靠近触发控件，字段报错时输入框保持原位。镜片继续使用 Desktop UI Kit 的原材质，退出保留到最后一帧。 |
| 阅读与影集 | 阅读字段与玻璃外壳一起准备，慢载时可继续使用已显示的布局。影集切换期间保留当前表单、焦点和已打开的面板，连续改画幅时从当前宽度重定向。覆盖了等待到可用、禁用、校验、预览及源码抽屉。 |
| 页面组合与动效示例 | 320px 列表在已有两行内容时，刷新骨架原先把约 128px 的区域撑到 318px。修后按现有行占位。窄窗侧栏从实际表头下沿打开，快速关开可反向。详情抽屉退出时保留原正文，版本列表里已有的行重排时保持可见。 |

普通展开采用约 250ms 的 ease-out，退出约 200ms ease-in。参考 Animate UI 可在另一项关闭期间改变展开目标的交互。默认控件继续用 HeroUI 3.2.8 的语义，玻璃沿用 Desktop UI Kit 固定提交 `6e2c8a6`。拖动直接响应输入，减少动效时保留最终状态与键盘、指针行为。[Animate UI Accordion](https://animate-ui.com/docs/primitives/base-ui/accordion)

## 覆盖与边界

独立入口实际挂载了 37 个示例，每个都检查桌面浅色和 320px 深色系统减少动效。目录的 71 个运行时导出按真实消费位置登记，标签、分隔线等静态内容跟随其承载页面检查。另从 12 张默认卡、10 张玻璃卡、两套阅读和影集入口走操作路径。窄窗、矮窗、长文换行、滚动、键盘、触控模拟、系统与应用减少动效分项留有记录。[可操作示例](http://127.0.0.1:4184/review/)

玻璃滑块以鼠标和触控模拟做了 8 次连续拖动，在 48 个位置读回控件数值。换肤时另测了慢载期间打开影集预览、源码抽屉和画幅菜单，检查最后的选值和键盘焦点。Chrome 执行全套交互，Edge 单独从 4184 和离线文件进入两套风格，操作阅读、影集、下载和滑块。复验后可在本机 `artifacts/motion-coverage/after/coverage.json` 查导出与示例覆盖，在 `artifacts/motion-audit/glass/after/slider.json` 和 `artifacts/motion-audit/samples/after/checks.json` 查逐项测量。

Chrome 在本机报告触屏能力时，React Aria 的 ComboBox 首次定位会等待潜在软键盘引起的视口变化。复核从选项实际绘出后检查命中、选择和回焦。录像依据浏览器交付的合成帧，导出的重复帧仅保持实测时长。Safari、Firefox、实体触屏、系统软键盘和读屏器待实机验证。

使用安装包构建基础表单，产物含 306 个模块，JavaScript 共 366,254 字节，与基线文件的 SHA-256 一致。只有实际使用 Drawer 的消费者才需要它的手势适配。

## 复验

1. 运行 `npm run verify` 和 `npm run review:build`，启动本机生产预览。离线展厅是 `out/Ethen-UI-Preview.html`。
2. 运行 `npm run test:browser` 和 `npm run review:motion -- http://127.0.0.1:4184/ .`。后一个命令依次复查组件、样板、组合和展厅，并把测量留在 `artifacts/`。可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定本机 Chrome。
3. 原验收机器保留了 `artifacts/motion-review/` 下的两侧录像和采样清单。运行 `node scripts/design-motion-replay.mjs check http://127.0.0.1:4184/ .` 可从 HTTP 和离线文件复验该批录像的解码与播放控件。离线报告在 `out/motion-review/index.html`。
4. 全新 checkout 可执行前两步。另录对照需要 ffmpeg 和 ffprobe。当前干净提交构建了主展厅和独立示例后，用 `node scripts/design-motion-replay.mjs after http://127.0.0.1:4184/ HEAD . artifacts/recheck-motion` 录制新的一侧。可复制原验收机器上的 `before/` 到本次证据目录，也可从本机原历史取出 `255d6e3`，单独构建并启动两个入口，将采集参数改为 `before`、基线网址、`255d6e3`、基线源码目录和本次证据目录。两侧使用同一浏览器版本。运行 `node scripts/design-motion-replay.mjs report artifacts/recheck-motion out/recheck-motion`，再用 `node scripts/design-motion-replay.mjs check http://127.0.0.1:4184/ . recheck-motion` 检查新报告的 HTTP 与离线播放。
