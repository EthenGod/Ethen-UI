# AI 接入 Ethen UI

## 确认范围和风格

先读目标项目的 `AGENTS.md`、依赖、锁文件和样式入口。确认本次接入的页面、首屏要提供的操作、要保留的状态和目标环境。设置页和工具页优先在首屏放主控件或数据。[首屏设计参考](https://github.com/google-gemini/demolab/blob/main/skills/gemini-frontend-design/SKILL.md)

宿主使用 React 19 和 React DOM 19，支持 ESM、JSX 和 CSS 导入。成品包要求 Node.js `>=22.12.0`。核对 `@ethengod/ui` 的实际版本。首次接入用私有 tar 包安装并更新锁文件。[安装方法](README.md#安装)

已有区域沿用所选风格。新项目未指定时用 `default`。

| 风格 | 组件入口 | 主题容器 | 样式 |
| --- | --- | --- | --- |
| `default` | `@ethengod/ui` | `Theme` | `@ethengod/ui/styles.css` |
| `glass` | `@ethengod/ui/glass` | `GlassTheme` | `@ethengod/ui/glass.css` |

用对应主题包住应用或接入区域，入口导入一次已编译的样式。额外样式按所选 `libraries[].styles` 和组件条目引入。[组件目录](catalog.json)

## 补充目标项目的 AGENTS.md

在目标项目的 `AGENTS.md` 追加或更新这个小节，保留现有规则。文件缺失时在项目根目录创建。把占位符换成实际要求。

```markdown
## Ethen UI 接入

- `<页面或目录>` 使用 `<default 或 glass>` 风格。
- 在 `<浏览器或 WebView、支持的窗口尺寸>` 验收。
- 保留 `<项目特有的校验、状态、操作和设计约定>`。验收 `<本项目必测的流程>`。
- 修改这些界面前，从已安装的 `@ethengod/ui` 读取 `AI_INTEGRATION.md`、`catalog.json` 和 `COMPONENTS.md`。按本节要求验收。
```

## 接入页面

页内筛选选用 `FocusSearch` 或 `GlassFocusSearch`，传入调用方筛选后的候选，并把下方稳定的结果容器（含空状态）传给 `resultsRef`。字段、候选和结果共用一个有留白的圆角开口，页面其他模块放在开口之外。全局入口选用 `SpotlightSearch` 或 `GlassSpotlightSearch`，传入项目自己的索引和选择回调。[组件手册](COMPONENTS.md)

- 沿用项目的设计说明。需要补写 `DESIGN.md` 时，从现有主题、组件和真实页面整理颜色、字号、间距与状态用法。具体值引用现有变量。[格式参考](https://github.com/google-labs-code/design.md/blob/main/docs/spec.md) [提取方法](https://github.com/google-labs-code/stitch-skills/blob/main/plugins/stitch-design/skills/extract-design-md/SKILL.md)
- 优先复用相应风格的公开组件。用 `npx --no-install ethen-ui find 设置 --json` 查已安装版的目录。以组件手册和类型为准。默认组件使用 HeroUI v3 接口，页面组合查包内的 `RECIPES.md`。缺少合适的组件时说明缺口。[库的设计约定](DESIGN.md) [组件手册](COMPONENTS.md)
- 保留字段名、校验、请求和重置。保存失败时保留输入。浮层跟随触发区主题，细节见包内的 `docs/MAINTENANCE.md`。动效优先用组件自带效果。额外动效和可调分栏分别按需使用 `/motion` 和 `/layout`。采用新的浏览器能力时核对目标环境和降级方案。[浏览器实现指南](https://developer.chrome.com/docs/modern-web-guidance)

## 完成验证

运行目标项目已有的类型检查、测试和构建。用实际安装版本，在目标环境复测主要操作及加载、空、错误、禁用、等待和成功状态。保存场景检查重置、失败后的输入和重复提交。

用键盘走一遍关键流程。检查 Tab、方向键、Esc、关窗回焦和图标按钮的可访问名称。实看文字对比度、触屏点击范围、深浅色、窄窗与减少动画。玻璃另查菜单与弹层位置、退场材质、卸载清理和 `effects={false}` 下的静态降级。报告实测通过项和待测环境。[无障碍检查方法](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/skills/a11y-debugging/SKILL.md)

## 可复制的接入提示词

```text
把 <页面或模块> 接入 Ethen UI。先读目标项目规则和实际安装版本的 AI_INTEGRATION.md、catalog.json 及对应组件手册。确认页面目标、首屏主操作、风格和支持环境。将接入范围、风格、目标环境及项目特有的验收要求追加或更新到目标项目的 AGENTS.md。

用该风格的公开组件、主题和样式。沿用现有设计说明，接回真实数据、字段、校验和请求，保留加载、空、失败、等待和成功状态。缺少组件或环境支持时指出具体缺口。

执行指南中的验收项。交付时列出已接入的页面、实际通过的检查和待测环境。
```
