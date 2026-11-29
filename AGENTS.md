# Ethen UI

目标：让应用直接复用组件、动效和完整页面组合。先读 AI_INTEGRATION.md、catalog.json 和相关组件文档。

- 基础控件与自有组合：src/components/，公开入口 src/index.ts。
- 主题与样式：src/theme.tsx、src/styles.css。
- 动效：src/motion/，独立入口。玻璃：src/glass/，独立入口。
- shadcn 布局适配：src/layout/。页面组合：src/recipes/。
- 预览：preview/。自动化：tests/、scripts/。
- 样式类使用 eu- 前缀。基础控件沿用 HeroUI v3 的实际 API，不混入 v2 示例。
- 普通入口不导入 motion 或玻璃运行时。组件状态、焦点和表单行为优先复用上游实现。
- 不覆盖第三方许可。引用旧库材质时保留来源与 GPL-3.0-only。
- 修改行为后运行 typecheck、test、build。交付前运行实际安装验证和浏览器交互检查。
- 记录可复用经验到 HANDOFF.md；不记录敏感信息或临时调试过程。

这是新库，不直接改写 Desktop-UI-Kit 的既有 API。
