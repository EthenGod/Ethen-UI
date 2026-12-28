# 动效实现来源

## Motion Primitives

- 作者：ibelick。Copyright (c) 2024 ibelick。
- 许可证：MIT，完整原文见 `licenses/motion-primitives.txt`。
- 固定提交：`120f64f6ca60348e251f929e9c81f11ccbe45eda`。
- AnimatedNumber 原文件：https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/components/core/animated-number.tsx
- 原 blob：`d962410dea49542e6668928469c62af4bebfd890`。
- 保留 useSpring + useTransform 的数字动画实现；增加固定语义内容、Intl 格式参数和减少动画时的直接更新。使用稳定的 span，不在每次渲染时创建新组件类型。
- ContentTransition 原文件：https://github.com/ibelick/motion-primitives/blob/120f64f6ca60348e251f929e9c81f11ccbe45eda/components/core/transition-panel.tsx
- 原 blob：`15091cc22fb4ceab8ced13a5e155dd02abe30523`。
- 保留按 key 的 AnimatePresence + popLayout 结构。改为 stateKey 接口，统一过渡并对退场内容设置 inert。退场时暂时解除原生控件的表单关联，避免阻断新面板的校验和提交。快速回切时恢复关联。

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
