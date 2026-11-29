# 使用 Ethen UI

先确认已安装 @ethengod/ui，并读取 node_modules/@ethengod/ui/AI_INTEGRATION.md、catalog.json 和对应的 COMPONENTS.md / RECIPES.md。

优先使用完整页面组合。业务代码通过包名导入，入口导入一次 styles.css。沿用项目的 Theme 预设。字段、状态、焦点与动效使用库的实现。

Button 使用 HeroUI v3 的 onPress、isDisabled、isPending；自有 Field 使用 value/onValueChange，ToggleField 使用 isSelected/onChange。不要混用旧版 API。

动效、玻璃和可调整分栏按需导入各自子路径。保留业务校验、保存和失败处理。验证类型、构建、真实交互、明暗、窄窗、键盘与减少动态效果。

本文是目标项目规则的补充，不覆盖该项目已有 AGENTS.md。
