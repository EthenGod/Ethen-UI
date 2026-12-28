# 动效实现来源

## Motion Primitives

- 作者：ibelick。Copyright (c) 2024 ibelick。
- 许可证：MIT，完整原文见 `licenses/motion-primitives.txt`。
- 固定提交：`120f64f6ca60348e251f929e9c81f11ccbe45eda`。
- AnimatedNumber 原文件：https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/components/core/animated-number.tsx
- 原 blob：`d962410dea49542e6668928469c62af4bebfd890`。
- 历史版本使用 useSpring 和 useTransform。本版由本地阻尼方程和浏览器逐帧取样驱动，更新中途保留速度。固定语义值、Intl 格式、减少动画与宿主结构仍由 Ethen UI 维护。
- ContentTransition 原文件：https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/components/core/transition-panel.tsx
- 原 blob：`15091cc22fb4ceab8ced13a5e155dd02abe30523`。
- 历史版本基于 AnimatePresence 和 popLayout。当前由本地键控面板管理器与 CSS 控制退场，隐藏面板暂时解除表单关联，快速回切恢复输入、单选与校验。

## Magic UI 免费仓库

- Copyright (c) Magic UI。
- 许可证：MIT，完整原文见 `licenses/magic-ui.txt`。不包括 Magic UI Pro。
- 固定提交：`1278d872938a718a27fd026da314f3c0f48d85e6`。
- BorderBeam 原文件：https://github.com/magicuidesign/magicui/blob/1278d872938a718a27fd026da314f3c0f48d85e6/apps/www/registry/magicui/border-beam.tsx
- 原 blob：`f35bb34ccbeb836013f4b3b4b4bebe1084a8482d`。
- 保留掩膜、渐变光点和 offsetPath 边框运动，使用 eu- CSS 和浏览器的 Web Animations API。首圈从 initialOffset 指定的百分比开始，reverse 只改变行进方向。页面隐藏、离屏或减少动画时停在当前位置，恢复后接着走。无法绘制边框路径或启用强制颜色时隐藏装饰。

## 自有组合

MotionProvider、Reveal、StaggerList 为 Ethen UI 自有组合。统一跟随系统设置和所在 Theme 或 GlassTheme 的减少动画选项。StaggerList 的额外交错延迟最多 240ms，避免长列表等待。

Animate UI、React Bits 和 Aceternity 的源代码未收录。它们的分发条款与以上 MIT 来源不同；新来源必须逐项记录许可与固定版本。
