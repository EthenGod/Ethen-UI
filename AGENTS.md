# Ethen UI

## 接手状态

先读 [HANDOFF.md](HANDOFF.md) 和[开放问题](docs/handoff/ISSUES.md)，核对当前提交与本机预览。两套风格已有实跑样板、逐项覆盖和动效回放。视觉取舍由 Ethen 复核，工程结果按源码版本登记。原展厅历史与 GitHub 审查快照的对应关系见交接页。使用旧快照作对照时，保留较新的本地源码与用户改动。长期实现契约见[维护约定](docs/MAINTENANCE.md)。

## 项目约定

目标：长期维护默认风格与液态玻璃风格两套组件库。先读 AI_INTEGRATION.md、catalog.json 和对应组件文档，明确选择 default 或 glass。

- 默认控件：src/components/，公开入口 src/index.ts。主题：src/theme.tsx、src/theme.css、src/styles.css。
- 玻璃控件：src/glass/，公开入口 src/glass/index.ts，独立 glass.css。保留原材质契约与来源。
- 动效、分栏和页面组合分别在 src/motion/、src/layout/、src/recipes/。它们是按需技术入口，不是额外风格。
- 展示站：preview/main.tsx、preview/preview.css；真实控件演示：preview/gallery/。只按默认与液态玻璃两套浏览。
- 默认控件使用 HeroUI v3 实际 API；玻璃控件使用已声明的 Glass API，不混用状态属性。
- 自有样式使用 eu- 前缀；玻璃继承的 dk- 是内部实现。不能给 HeroUI 复合节点打 dk 类伪装玻璃。
- 普通入口不导入 motion、分栏或玻璃运行时。组件状态、焦点和表单行为优先复用已采用的语义实现。
- 玻璃抽屉四边留空、四角圆角；菜单独立交互；出现/退出时镜片材质持续。减少动画与 effects=false 必须保留可用结果。
- 不覆盖第三方许可。改编 Desktop-UI-Kit 时保留固定来源与 GPL-3.0-only。
- 修改行为后运行 typecheck、test、build。交付前验证真实安装、浏览器交互和运行时开销。
- 修改导出后同步 scripts/catalog-data.mjs、手册和示例，再生成目录。技术 category 不能替代风格 library。
- 长期契约更新 docs/MAINTENANCE.md；交接状态更新 HANDOFF.md 与问题清单。验证记录绑定源码和执行范围，不记录敏感信息。

这是独立新库。旧 Desktop-UI-Kit 仓库保持独立，不直接改写它的 API。
