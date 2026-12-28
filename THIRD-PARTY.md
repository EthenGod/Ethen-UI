# 第三方来源与改动

本项目的整体许可为 **GPL-3.0-only**，保留自己 Desktop UI Kit 已有材质的许可。组件安装包由项目构建生成。第三方组件仍保留各自声明。

## 直接采用的实现

| 来源 | 锁定版本或提交 | 采用部分 | 处理方式与声明 |
| --- | --- | --- | --- |
| [HeroUI](https://github.com/heroui-inc/heroui) | `@heroui/react` 与 `@heroui/styles` 3.2.8 | 31 个基础组件及其样式 | 依赖使用，保留 v3 API；Apache-2.0，`docs/licenses/HeroUI-Apache-2.0.txt` |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/bases/aria/ui/resizable.tsx) | `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` | ResizablePanelGroup / Panel / Handle | 从真实源码适配 eu- 样式、可访问名称；底层 react-resizable-panels 4.27.0；MIT，`docs/licenses/shadcn-MIT.txt` |
| [Motion Primitives](https://github.com/ibelick/motion-primitives/tree/120f64f6ca60348e251f929e9c81f11ccbe45eda) | `120f64f6ca60348e251f929e9c81f11ccbe45eda` | AnimatedNumber、transition-panel → ContentTransition | 增加统一偏好、格式化、稳定语义值和退出内容 inert；MIT，`src/motion/licenses/motion-primitives.txt` |
| [Magic UI 免费仓库](https://github.com/magicuidesign/magicui/tree/1278d872938a718a27fd026da314f3c0f48d85e6) | `1278d872938a718a27fd026da314f3c0f48d85e6` | BorderBeam | 保留渐变、掩膜和路径原理，转为 eu- CSS；增加离屏/隐藏停止；MIT，`src/motion/licenses/magic-ui.txt` |
| [Desktop UI Kit](https://github.com/EthenGod/Desktop-UI-Kit/tree/6e2c8a657069e7e8a73dc69a2fae6f25241def5b) | `6e2c8a657069e7e8a73dc69a2fae6f25241def5b` | 玻璃运行时、材质、主题、选中层、输入、选择器、分段选择、滑块与浮层结构 | 保留原材质和输入契约；纯 React 部分迁移，依赖 Base UI 的行为以已安装的 React Aria 适配；GPL-3.0-only，根 `LICENSE` |
| [Radix Colors](https://github.com/radix-ui/colors) | 3.0.0 | 上述原材质使用的 gray / slate / blue 明暗色值 | 从锁定包保留 sRGB / Display-P3 并限制作用域；MIT，`src/glass/RADIX-COLORS-LICENSE.txt` |
| [Desktop UI Kit 的 ScrollArea](https://github.com/EthenGod/Desktop-UI-Kit/blob/6e2c8a657069e7e8a73dc69a2fae6f25241def5b/src/components/scroll-area.tsx) | 同一提交的 `scroll-area.tsx` 和 `scroll-area.css` | 两套风格的滚动区域、滚动条尺寸和活动状态 | 内层使用原作同版 `@base-ui/react` 1.9.0 的 ScrollArea，文档滚动条沿用其尺寸、活动换色和显隐时序，按展厅及影集的标题高度定位。原作 GPL-3.0-only，Base UI 的 MIT 许可见 [随包声明](docs/licenses/Base-UI-MIT.txt)。 |

更细的来源文件、blob、行为改动在 `src/motion/SOURCES.md`、`src/glass/SOURCES.md`。第三方的完整声明随源码包分发。

FieldGroup 从 shadcn/ui 的 FieldSet、FieldLegend、FieldGroup 组合适配而来。保留 fieldset、legend 和 data-slot 结构，以本库间距样式取代 Tailwind 类。许可为 MIT。[固定版本的字段源码](https://github.com/shadcn-ui/ui/blob/0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4/apps/v4/registry/new-york-v4/ui/field.tsx) · [许可](docs/licenses/shadcn-MIT.txt)

阅读排版的状态切换复用上述 Motion Primitives 的 ContentTransition。本轮对照了 Animate UI Copy 在状态替换时的出现、退出与即时按压反馈，未分发其组件源码。[核对的 Copy 实现](https://github.com/imskyleen/animate-ui/blob/9873c628afdcdb030e74dc2930774a2aa473bd39/apps/v1/apps/www/components/buttons/copy.tsx) · [该修订的分发条款](https://github.com/imskyleen/animate-ui/blob/9873c628afdcdb030e74dc2930774a2aa473bd39/LICENSE.md)

## 随源码内置的上游模块

每个目录的 `manifest.json` 记录 npm 包、固定版本、下载地址、完整性值、选用的导出和输入、输出文件的 SHA-256。各自的 `LICENSE.md` 随源码分发。更新方法见[维护约定](docs/MAINTENANCE.md#内置模块的单独更新)。

| 目录 | 固定来源 | 使用范围 |
| --- | --- | --- |
| [icons](src/vendor/icons/manifest.json) | [lucide-react 1.84.0](https://www.npmjs.com/package/lucide-react/v/1.84.0) · ISC 和 Feather MIT | 按组件与展厅使用的名称抽取图形、别名、工厂和渲染辅助模块。通过原包读取宿主 LucideProvider。 |
| [motion](src/vendor/motion/manifest.json) | [framer-motion 14.14.0](https://www.npmjs.com/package/framer-motion/v/14.14.0) · MIT | 采用 motion/react 原本转出的 AnimatePresence、MotionConfig、useIsPresent、useSpring、useTransform 及辅助模块。保留原渲染器、共享上下文和 motion-dom 调度。 |
| [panels](src/vendor/panels/manifest.json) | [react-resizable-panels 4.27.0](https://www.npmjs.com/package/react-resizable-panels/v/4.27.0) · MIT | 展厅从原版 ESM 和声明中使用 Group、Panel、Separator。对外的 /layout 继续与宿主使用同一包。 |
| [classes](src/vendor/classes/manifest.json) | [tailwind-merge 3.7.1](https://www.npmjs.com/package/tailwind-merge/v/3.7.1) · MIT | 从 twMerge 入口复制所需的 TypeScript 源文件。 |

上游文本统一为 LF 并移除没有随附映射文件的 sourceMappingURL 注释。图标、动效和类名的入口、类型转出和标注为 shared 的上下文连接文件由本项目生成。为便于消费项目移除未使用的图标，生成器给原版图标工厂调用及 Icon 的 forwardRef 添加纯调用标记，移除图标数据字面量上未使用的独立读取语句 `__iconData.node;`。图形、别名和绘制参数保持原样。上游代码及版权归原作者。

## 其他依赖

本地交互样板的照片为国际空间站第 49 次远征队拍摄的 *Little Bahama Bank*（ISS049-E-41356，2016-10-20）。NASA / Johnson Space Center 提供影像。展厅使用宽 1280px 的 JPEG，随单文件预览内嵌。摄影署名保留在样张下方。[NASA Earth Observatory 原图与说明](https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/)

Motion 14.14.0 提供动效运行时。React / ReactDOM 为使用项目的 peer dependencies。React Aria 与相关包支持 HeroUI 的语义交互、两套主题的 portal，以及玻璃按钮、开关和浮层适配。Lucide 1.84.0 提供图标，ISC 声明位于 `docs/licenses/Lucide-ISC.txt`。库内代码收集条件类名，tailwind-merge 处理冲突。clsx 仍可能由其他包间接引入。精确依赖以 `package.json` 和仓库 `package-lock.json` 为准，安装时依赖包自带其许可证。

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
