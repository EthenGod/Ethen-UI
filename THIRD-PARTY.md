# 第三方来源与改动

本项目的整体许可为 **GPL-3.0-only**，保留自己 Desktop UI Kit 已有材质的许可。组件安装包由项目构建生成。第三方组件仍保留各自声明。

## 直接采用的实现

| 来源 | 锁定版本或提交 | 采用部分 | 处理方式与声明 |
| --- | --- | --- | --- |
| [HeroUI](https://github.com/heroui-inc/heroui) | `@heroui/react` 与 `@heroui/styles` 3.2.8 | 31 个基础组件及其样式 | 依赖使用，保留 v3 API；Apache-2.0，`docs/licenses/HeroUI-Apache-2.0.txt` |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/bases/aria/ui/resizable.tsx) | `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` | ResizablePanelGroup / Panel / Handle | 历史包装器基于 react-resizable-panels 4.27.0。现有分栏求解、交互和渲染为本地实现。保留早期字段分组与分栏适配来源。MIT，`docs/licenses/shadcn-MIT.txt` |
| [Motion Primitives](https://github.com/ibelick/motion-primitives/tree/120f64f6ca60348e251f929e9c81f11ccbe45eda) | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | AnimatedNumber、transition-panel → ContentTransition | 增加统一偏好、格式化、稳定语义值和退出内容 inert；MIT，`src/motion/licenses/motion-primitives.txt` |
| [Magic UI 免费仓库](https://github.com/magicuidesign/magicui/tree/1278d872938a718a27fd026da314f3c0f48d85e6) | `1278d872938a718a27fd026da314f3c0f48d85e6` | BorderBeam | 保留渐变、掩膜和路径原理，转为 eu- CSS；增加离屏/隐藏停止；MIT，`src/motion/licenses/magic-ui.txt` |
| [Desktop UI Kit](https://github.com/EthenGod/Desktop-UI-Kit/tree/6e2c8a657069e7e8a73dc69a2fae6f25241def5b) | `6e2c8a657069e7e8a73dc69a2fae6f25241def5b` | 玻璃运行时、材质、主题、选中层、输入、选择器、分段选择、滑块与浮层结构 | 保留原材质和输入契约；纯 React 部分迁移，依赖 Base UI 的行为以已安装的 React Aria 适配；GPL-3.0-only，根 `LICENSE` |
| [Radix Colors](https://github.com/radix-ui/colors) | 3.0.0 | 上述原材质使用的 gray / slate / blue 明暗色值 | 从锁定包保留 sRGB / Display-P3 并限制作用域；MIT，`src/glass/RADIX-COLORS-LICENSE.txt` |
| [Desktop UI Kit 的 ScrollArea](https://github.com/EthenGod/Desktop-UI-Kit/blob/6e2c8a657069e7e8a73dc69a2fae6f25241def5b/src/components/scroll-area.tsx) | 同一提交的 `scroll-area.tsx` 和 `scroll-area.css` | 两套风格的滚动区域、滚动条尺寸和活动状态 | 内层使用原作同版 `@base-ui/react` 1.9.0 的 ScrollArea，文档滚动条沿用其尺寸、活动换色和显隐时序，按展厅及影集的标题高度定位。原作 GPL-3.0-only，Base UI 的 MIT 许可见 [随包声明](docs/licenses/Base-UI-MIT.txt)。 |

更细的来源文件、blob、行为改动在 `src/motion/SOURCES.md`、`src/glass/SOURCES.md`。第三方的完整声明随源码包分发。

FieldGroup 从 shadcn/ui 的 FieldSet、FieldLegend、FieldGroup 组合适配而来。保留 fieldset、legend 和 data-slot 结构，以本库间距样式取代 Tailwind 类。许可为 MIT。[固定版本的字段源码](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/new-york-v4/ui/field.tsx) · [许可](docs/licenses/shadcn-MIT.txt)

阅读排版的状态切换复用本地 ContentTransition。本轮对照了 Animate UI Copy 在状态替换时的出现、退出与即时按压反馈，未分发其组件源码。[核对的 Copy 实现](https://github.com/imskyleen/animate-ui/blob/9873c628afdcdb030e74dc2930774a2aa473bd39/apps/v1/apps/www/components/buttons/copy.tsx) · [该修订的分发条款](https://github.com/imskyleen/animate-ui/blob/9873c628afdcdb030e74dc2930774a2aa473bd39/LICENSE.md)

## 其他依赖

本地交互样板的照片为国际空间站第 49 次远征队拍摄的 *Little Bahama Bank*（ISS049-E-41356，2016-10-20）。NASA / Johnson Space Center 提供影像。展厅使用宽 1280px 的 JPEG，随单文件预览内嵌。摄影署名保留在样张下方。[NASA Earth Observatory 原图与说明](https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/)

原版本使用 Motion 14.14.0 和 Lucide 1.84.0。如今由本库的 src/motion 和 src/icons 实现。历史来源与 ISC 声明保留在 docs/licenses/Lucide-ISC.txt 和上述动效记录。完整包仍以 React、React DOM 为宿主，使用 HeroUI、React Aria 和相关工具、Base UI 和国际化日期工具。clsx 与 React Aria SSR 不再是直接依赖，旧组件可能通过其他包继续加载它们。精确依赖以 package.json 与 package-lock.json 为准。

两套通知队列使用已有依赖 `@base-ui/react` 1.9.0 的 [Toast](https://base-ui.com/react/components/toast) 公开 API，复用队列、计时和键盘访问。横向轻扫、纵向拖动与回弹、外观和业务接口由本库提供。[MIT 许可](docs/licenses/Base-UI-MIT.txt)

Tailwind 4.3.5 只在库开发和编译阶段生成样式。消费者直接引入已编译 CSS。

## 本版本范围

没有复制 Animate UI、React Bits、Aceternity 或 Magic UI Pro 的组件源码。以后接纳新源码时，单独记录来源、版本、许可证、必要声明和本地改动。

`docs/schemas/shadcn-registry*.json` 是从官方 schema 地址保存的格式快照，用来验证 registry 产物；它们不扩充组件目录。规则条目只写入 `docs/ethen-ui.md`，不会覆盖项目已有代理规则。

## 界面字体

- [Open Sans](https://github.com/googlefonts/opensans) 来自 [@fontsource-variable/open-sans 5.3.1](https://www.npmjs.com/package/@fontsource-variable/open-sans/v/5.3.1) 的 `open-sans-latin-wght-normal.woff2`。随包 48,320 字节，[SIL OFL 1.1](docs/licenses/Open-Sans-OFL.txt)。
- [Noto Sans Mono](https://github.com/notofonts/latin-greek-cyrillic) 来自 [@fontsource-variable/noto-sans-mono 5.3.1](https://www.npmjs.com/package/@fontsource-variable/noto-sans-mono/v/5.3.1) 的 `noto-sans-mono-latin-wght-normal.woff2`。随包 32,108 字节，[SIL OFL 1.1](docs/licenses/Noto-Sans-Mono-OFL.txt)。
- [Noto Sans CJK SC Regular 2.004](https://github.com/notofonts/noto-cjk/blob/f8d157532fbfaeda587e826d4cd5b21a49186f7c/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf) 为完整原版，16,437,364 字节，SHA-256 `2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b`。[SIL OFL 1.1](docs/licenses/Noto-Sans-CJK-OFL.txt)，版权见字体元数据。仅带 Regular 一款，回退时粗细与 MiSans 可变字有区别。
- [MiSans](https://hyperos.mi.com/font/download) 不在仓库和组件包内。接入应用单独下载并原样嵌入，按[官方说明](https://hyperos.mi.com/font/faq)在软件内注明使用。已核验的官方简体中文包中 `MiSansVF.ttf` 为 20,093,424 字节，SHA-256 `0ddef90648998900175cfdca9a6f087a2544c182f130b0ad4f7e94a03a115e79`，字重轴 150–700。禁止单独分发或修改该字体。上游更新时重新核验许可、来源和实际渲染后再改摘要。
