# 使用 Ethen UI

先确认已安装 @ethengod/ui，并读取 node_modules/@ethengod/ui/AI_INTEGRATION.md、catalog.json 和对应组件文档。

依照已安装指南的「补充目标项目的 AGENTS.md」，保留目标项目原有规则，填写「Ethen UI 接入」小节，并将「独立追加基础界面规范」里的全文原样另行追加。已经存在的原文只保留一份。

对外只有 default 与 glass 两套风格。沿用项目选择，未指定时使用 default。默认风格导入 @ethengod/ui、styles.css，用 Theme 包裹；玻璃风格导入 @ethengod/ui/glass、glass.css，用 GlassTheme 包裹并选用 Glass 前缀控件。

默认 Button 使用 onPress、isDisabled、isPending；Field 使用 value/onValueChange，ToggleField 使用 isSelected/onChange。GlassButton 使用 onPress、isDisabled、pending；GlassField/GlassSelect 接收原生 onChange 事件，GlassSwitch 使用 checked/onCheckedChange。不能混用两套属性。

默认页面可复用 recipes；motion 与 layout 是按需技术入口，不是额外风格。保留业务字段、校验、保存与失败处理。不要用内部 dk 类给 HeroUI 伪装玻璃控件。

验证类型、构建、真实安装与交互，检查浮层、明暗、窄窗、键盘及减少动态效果。实际结果单独报告，不沿用旧版测试数字。

本文补充目标项目规则，不覆盖已有 AGENTS.md。

接入时按已安装包的 AI_INTEGRATION.md 更新目标项目 AGENTS.md 的 Ethen UI 接入小节。另将「独立追加基础界面规范」里的全文原样加入同一文件。保留已有规则，不要只用链接代替原文。
