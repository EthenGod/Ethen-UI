# Ethen UI

> 打开展厅的 `/#default` 或 `/#glass`，首屏可编辑文档标题、调字号、打开阅读弹窗和版面抽屉。原影集封面仍在标题下的“交互样板”入口。[本机交接与复验](HANDOFF.md)

两套长期复用的 React 组件库：**默认风格**与**液态玻璃风格**。默认控件基于 HeroUI v3；玻璃控件延续 Desktop-UI-Kit 的材质、选中层与输入反馈。

[打开组件展厅](https://ethen-ui-gallery.ethengod.chatgpt.site) · [组件手册](COMPONENTS.md) · [AI 接入](AI_INTEGRATION.md)

## 安装

包名为 `@ethengod/ui`，当前版本 0.1.0，尚未发布到公共 npm。线上展厅“接入项目”提供已部署版本 3 的安装包，不包含本次交接整理。继续开发请使用完整源码交接包；消费安装可在该源码根目录重新构建 tar（含源码、类型、样式和 AI 规范）：

```sh
npm ci
npm pack
```

把产物放到目标 React 19 项目的 `vendor/`，再安装实际文件：

```sh
npm install ./vendor/ethengod-ui-0.1.0.tgz
```

样式已编译。目标项目支持 ESM、JSX 与 CSS 导入即可，不需要为组件库再配置 Tailwind 插件。

## 默认风格

使用 `Theme`、普通组件名称和 `styles.css`。默认蓝色强调、中性表面、常规 40px 控件；明暗跟随系统。

```tsx
import { useState } from 'react'
import { Theme, Field, ToggleField, Button, type ColorMode } from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function DefaultPreferences({ mode }: { mode?: ColorMode } = {}) {
  const [name, setName] = useState('Ethen')
  const [message, setMessage] = useState('')
  return (
    <Theme mode={mode}>
      <div style={{ display: 'grid', gap: 16, padding: 24, maxWidth: 420 }}>
        <Field label="显示名称" value={name} onValueChange={setName} />
        <ToggleField label="启用通知" defaultSelected />
        <Button onPress={() => setMessage(`已保存：${name}`)}>保存</Button>
        <span role="status">{message}</span>
      </div>
    </Theme>
  )
}
```

## 液态玻璃风格

使用 `GlassTheme`、`Glass` 前缀组件和独立的 `glass.css`。按钮、字段、下拉、开关、滑块、分段选择、弹窗、抽屉与提示共用原库材质。玻璃主题可独立使用，无需在外层套默认 `Theme`。

```tsx
import { useId, useState } from 'react'
import {
  GlassTheme, GlassSurface, GlassField, GlassSwitch, GlassButton,
} from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function GlassPreferences({ mode }: { mode?: 'light' | 'dark' | 'system' } = {}) {
  const notificationsId = useId()
  const [name, setName] = useState('Ethen')
  const [message, setMessage] = useState('')
  return (
    <GlassTheme mode={mode} style={{ padding: 24, background: 'linear-gradient(135deg, var(--dk-bg), color-mix(in srgb, var(--dk-accent) 18%, var(--dk-bg)))' }}>
      <GlassSurface style={{ display: 'grid', gap: 16, padding: 24, maxWidth: 420 }}>
        <GlassField label="显示名称" value={name}
          onChange={event => setName(event.currentTarget.value)} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label htmlFor={notificationsId}>启用通知</label><GlassSwitch id={notificationsId} label="启用通知" defaultChecked />
        </div>
        <GlassButton onPress={() => setMessage(`已保存：${name}`)}>保存</GlassButton>
        <span role="status">{message}</span>
      </GlassSurface>
    </GlassTheme>
  )
}
```

光学增强依赖浏览器支持。`GlassTheme effects={false}` 保留静态材质并关闭可选运行时。两套控件的状态属性不同，切换风格时按 [接口对照](COMPONENTS.md#两套接口不要混用) 调整。

## 技术入口

界面只选默认或液态玻璃风格。以下子路径用于按需加载，不是额外视觉分类。

| 导入 | 内容 |
| --- | --- |
| `@ethengod/ui` | 默认 Theme、HeroUI 基础组件、字段和内容组合 |
| `@ethengod/ui/glass` | 玻璃主题、控件、浮层与底层材质 |
| `@ethengod/ui/recipes` | 默认风格的 AppShell、SettingsPage、DataListPage、DetailDrawer |
| `@ethengod/ui/layout` | 可调整分栏 |
| `@ethengod/ui/motion` | 按需使用的入场、内容过渡、连续数字等动效 |
| `@ethengod/ui/styles.css` | 默认、页面组合、分栏与动效样式 |
| `@ethengod/ui/glass.css` | 独立玻璃样式 |

普通入口不导入玻璃、Motion 或分栏运行时。保存请求和业务数据由应用提供。默认设置页的完整接入见 [SettingsStarter](registry/settings-starter.tsx)。

## 让 AI 使用

先让 AI 读取 [AI_INTEGRATION.md](AI_INTEGRATION.md) 与 [catalog.json](catalog.json)，确认 `default` 或 `glass`。目录中的 `library` 表示风格归属，`category` 仅表示组件、主题、动效等技术类型。

```sh
npx --no-install ethen-ui find Glass
npx --no-install ethen-ui find 设置 --json
```

命令读取已安装包的目录，不联网查询。设计约定见 [DESIGN.md](DESIGN.md)，维护路径见 [PROJECT_MAP.md](PROJECT_MAP.md)。

## 开发与验证

需要 Node.js 22.12+。以下命令在仓库根目录执行：

```sh
npm run dev
npm run typecheck
npm test
npm run build
npm run check:catalog
npm run check:examples
npm run check:consumer
npm run test:browser
```

展厅按两套风格浏览，支持搜索、交互预览和复制代码。组件包输出到 `dist/`，展示网页输出到 `out/`；本地重新构建后的安装包与规范输出到 `out/downloads/`；只有对应版本部署后，线上“接入项目”的下载才会更新。托管配置位于 `.openai/hosting.json`。

`npm run verify` 包含类型、单测、构建、目录、24 段当前示例与真实消费者检查，不包含浏览器或视觉验收。`check:examples` 从当前展厅与 README 提取示例，只检查公开 dist 类型。

`check:consumer` 将真实 tar 安装到库外项目，检查类型、构建、文档和运行时边界。浏览器检查需要 Playwright Chromium，或指定 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`。实际通过项和未验证环境以 [VALIDATION.md](VALIDATION.md) 为准。

## 来源与许可

项目采用 GPL-3.0-only，保留 Desktop-UI-Kit 的来源与许可。HeroUI、shadcn/ui、Motion Primitives、Magic UI 和其他依赖保留各自声明，详见 [THIRD-PARTY.md](THIRD-PARTY.md)。
