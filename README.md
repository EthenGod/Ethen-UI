# Ethen UI

长期复用的 React UI 组件库。HeroUI 提供基础控件，shadcn/ui 提供可调整分栏，Motion Primitives 与 Magic UI 提供精选动效。桌面设置布局与玻璃材质来自自己的 Desktop UI Kit。

**一个默认视觉体系，四套完整页面组合，独立的动效和玻璃入口。**

独立仓库地址：[EthenGod/Ethen-UI](https://github.com/EthenGod/Ethen-UI)。组件库位于仓库根目录，下列开发与构建命令均在此执行。

## 预览与开发

开发与构建需要 Node.js 22.12+；本次在 Node.js 24.22.3 验证。

```sh
npm ci
npm run dev
```

预览包括总览、组件、页面组合、动效、玻璃和 AI 接入。可以切换明暗、密度和减少动态效果，操作真实的保存、搜索、筛选和详情抽屉。

```sh
npm run build
```

构建输出：`dist/` 为可安装组件；`preview-dist/` 为网页；`preview-dist/Ethen-UI-Preview.html` 为可直接打开的离线预览。

## 安装到自己的项目

这是私有组件库，目前使用 tar 包交付。包名尚未发布到公共 npm。

在组件库中：

```sh
npm pack
```

在目标 React 19 项目中，安装实际生成的文件：

```sh
npm install ./vendor/ethengod-ui-0.1.0.tgz
```

基础样式已编译。目标项目使用支持 ESM、JSX 和 CSS 导入的构建工具即可，不需要再配置 Tailwind 插件来编译库的样式。

```tsx
import { Theme, Panel, Field, ToggleField, Button } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function Preferences() {
  return (
    <Theme mode="system" accent="indigo" density="comfortable">
      <Panel title="基本设置">
        <Field label="显示名称" name="displayName" defaultValue="Ethen" />
        <ToggleField label="启用通知" name="notifications" defaultSelected />
        <Button type="button">完成</Button>
      </Panel>
    </Theme>
  )
}
```

表单的值、保存回调和请求仍由应用管理。完整示例见 [SettingsStarter](registry/settings-starter.tsx)。

## 入口

| 导入 | 内容 |
| --- | --- |
| `@ethengod/ui` | HeroUI 基础组件、Field、Panel、SettingRow 等自有组合、Theme |
| `@ethengod/ui/recipes` | AppShell、SettingsPage、DataListPage、DetailDrawer |
| `@ethengod/ui/layout` | ResizablePanelGroup、ResizablePanel、ResizableHandle |
| `@ethengod/ui/motion` | MotionProvider、Reveal、StaggerList、AnimatedNumber、ContentTransition、BorderBeam |
| `@ethengod/ui/glass` | GlassTheme、GlassSurface、GlassSelection |
| `@ethengod/ui/styles.css` | 已编译的基础、页面组合和动效样式 |
| `@ethengod/ui/glass.css` | 玻璃的独立样式，使用玻璃时再导入 |

基础入口不导入 Motion、分栏或玻璃运行时。可选功能分别导入。安装依赖的体积与浏览器实际加载的体积不同，验证结果见 `VALIDATION.md`。

## 让 AI 使用

把 [AI_INTEGRATION.md](AI_INTEGRATION.md) 交给 AI。它先查 [catalog.json](catalog.json)，优先使用完整页面组合，沿用默认主题、交互和动效。

```sh
npm run catalog -- 设置
npm run catalog -- overlay
```

在安装了组件包的新项目内，也可以使用 `npx --no-install ethen-ui find 设置`。命令读取随包目录，不联网搜索。

人类阅读：[组件手册](COMPONENTS.md)、[页面组合](RECIPES.md)、[设计规范](DESIGN.md)。维护入口：[项目地图](PROJECT_MAP.md)、[已验证经验](HANDOFF.md)。

## 验证

```sh
npm run typecheck
npm test
npm run build
npm run check:catalog
npm run check:consumer
npm run test:browser
```

`check:consumer` 将真实 tar 包安装到库外项目，检查类型、构建、文档和可选运行时边界。浏览器检查使用构建后的预览，首次运行需安装 Playwright Chromium，或设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`。

## 来源与许可

项目采用 GPL-3.0-only，延续迁入材质的许可。HeroUI 为 Apache-2.0；shadcn/ui、Motion Primitives 与 Magic UI 所采用部分为 MIT。具体来源、固定版本、改动和完整声明见 [THIRD-PARTY.md](THIRD-PARTY.md)。Animate UI、React Bits 与 Aceternity 保留为候选来源，本版本未复制其受限组件源码。
