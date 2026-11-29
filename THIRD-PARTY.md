# 第三方来源与改动

本项目的整体许可为 **GPL-3.0-only**，保留自己 Desktop UI Kit 已有材质的许可。它是私有长期使用版本，不代表已发布到公共 npm。第三方组件仍保留各自声明。

## 直接采用的实现

| 来源 | 锁定版本或提交 | 采用部分 | 处理方式与声明 |
| --- | --- | --- | --- |
| [HeroUI](https://github.com/heroui-inc/heroui) | `@heroui/react` 与 `@heroui/styles` 3.2.8 | 31 个基础组件及其样式 | 依赖使用，保留 v3 API；Apache-2.0，`docs/licenses/HeroUI-Apache-2.0.txt` |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/bases/aria/ui/resizable.tsx) | `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` | ResizablePanelGroup / Panel / Handle | 从真实源码适配 eu- 样式、可访问名称；底层 react-resizable-panels 4.27.0；MIT，`docs/licenses/shadcn-MIT.txt` |
| [Motion Primitives](https://github.com/ibelick/motion-primitives/tree/120f64f6ca60348e251f929e9c81f11ccbe45eda) | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | AnimatedNumber、transition-panel → ContentTransition | 增加统一偏好、格式化、稳定语义值和退出内容 inert；MIT，`src/motion/licenses/motion-primitives.txt` |
| [Magic UI 免费仓库](https://github.com/magicuidesign/magicui/tree/1278d872938a718a27fd026da314f3c0f48d85e6) | `1278d872938a718a27fd026da314f3c0f48d85e6` | BorderBeam | 保留渐变、掩膜和路径原理，转为 eu- CSS；增加离屏/隐藏停止；MIT，`src/motion/licenses/magic-ui.txt` |
| [Desktop UI Kit](https://github.com/EthenGod/Desktop-UI-Kit/tree/6e2c8a657069e7e8a73dc69a2fae6f25241def5b) | `6e2c8a657069e7e8a73dc69a2fae6f25241def5b` | 原玻璃运行时、材质、主题与选中层 | 保留算法与原文件快照，仅作用域及 React 接入调整；GPL-3.0-only，根 `LICENSE` |
| [Radix Colors](https://github.com/radix-ui/colors) | 3.0.0 | 上述原材质使用的 gray / slate / blue 明暗色值 | 从锁定包保留 sRGB / Display-P3 并限制作用域；MIT，`src/glass/RADIX-COLORS-LICENSE.txt` |

更细的来源文件、blob、行为改动在 `src/motion/SOURCES.md`、`src/glass/SOURCES.md`。第三方的完整声明随源码包分发。

## 其他依赖

Motion 14.14.0 提供动效运行时；React / ReactDOM 为使用项目的 peer dependencies。React Aria 与相关包支持 HeroUI 的语义交互及主题 portal。Lucide 1.84.0 提供图标，ISC 声明位于 `docs/licenses/Lucide-ISC.txt`。clsx 和 tailwind-merge 仅组合类名。精确依赖以 `package.json` 和仓库 `package-lock.json` 为准，安装时依赖包自带其许可证。

Tailwind 4.3.5 只在库开发和编译阶段生成样式。消费者直接引入已编译 CSS。

## 本版本范围

没有复制 Animate UI、React Bits、Aceternity 或 Magic UI Pro 的组件源码。以后接纳新源码时，单独记录来源、版本、许可证、必要声明和本地改动。

`docs/schemas/shadcn-registry*.json` 是从官方 schema 地址保存的格式快照，用来验证 registry 产物；它们不扩充组件目录。规则条目只写入 `docs/ethen-ui.md`，不会覆盖项目已有代理规则。
