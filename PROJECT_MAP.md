# 项目地图

| 路径 | 职责 |
| --- | --- |
| src/index.ts | 基础公共入口 |
| src/components/index.ts | HeroUI 原样导出和自有组合导出 |
| src/components/fields.tsx | 字段、选择、开关和搜索 |
| src/components/display.tsx | 面板、设置行、状态与空内容 |
| src/theme.tsx、src/theme.css | 主题、偏好和浮层作用域 |
| src/styles.css | 基础 CSS 构建入口 |
| src/layout/ | shadcn 分栏适配 |
| src/recipes/ | 四种完整页面组合 |
| src/motion/ | 独立动效入口、来源和许可证 |
| src/glass/ | 独立玻璃入口、原材质与来源 |
| preview/ | 真实交互演示 |
| registry/ | AI 规则与可复制的业务接入样例 |
| catalog.json | 用途、入口、状态、来源索引 |
| registry.json | 符合 shadcn 形状的文件分发清单 |
| tests/ | 组件、表单、状态、偏好与清理行为 |
| scripts/ | 构建、目录、消费项目与浏览器验证 |
| docs/licenses/ | 依赖与改编代码的许可声明 |

修改公开 API 时同步类型、目录、手册和消费样例。验证产物放 artifacts/，不当成源代码提交。
