# Ethen UI

两套长期复用的 React 组件库：**默认风格**与**液态玻璃风格**。默认风格提供常用应用控件；液态玻璃风格提供折射材质、移动选中层与触控反馈。

[组件手册](COMPONENTS.md)、[AI 接入](AI_INTEGRATION.md)、[运行展厅](#开发与验证)

## 安装

`@ethengod/ui` 使用本次构建生成的 tar 包安装。成品包声明 Node.js `>=22.12.0`，宿主提供 React 19 和 React DOM 19。本机生产展厅的「接入项目」提供该次构建的安装包，含源码、类型、样式和 AI 规范。自行打包时先按[开发与验证](#开发与验证)选择 Node 版本，再从源码根目录运行以下命令。

```sh
npm ci
npm pack
```

把 tar 包放到目标 React 19 项目的 `vendor/`。在该项目根目录运行：

```sh
npm install ./vendor/ethengod-ui-0.1.0.tgz
```

如果文件名不同，使用 `npm pack` 输出或本机展厅下载的实际文件名。项目尚未发布到 npm。

在目标项目中保留 tar 包和更新后的锁文件，确保其他开发机与 CI 能执行 `npm ci`。更新到另一个同版本的构建时，替换 tar 包并显式重新运行同一条安装命令，不要只复制文件。使用说明、源文件和规范可从实际安装的 `node_modules/@ethengod/ui/` 读取。

样式已编译。目标项目支持 ESM、JSX 与 CSS 导入即可，不需要为组件库再配置 Tailwind 插件。

### 在接入项目内置字体

两套样式都带 Open Sans、Noto Sans Mono 拉丁可变字和完整的 Noto Sans CJK SC Regular 回退字库。中文界面首选 MiSans，需在目标应用构建前单独准备。开发机和私有 CI 都使用同一官方原件，无需在系统安装字体。

1. 从[小米官方下载页](https://hyperos.mi.com/font/download)阅读许可，下载简体中文 MiSans，解压并在仓库外保存 `MiSans/可变字体/MiSansVF.ttf`。不要转换、裁剪或把原包放进公共仓库、组件包、下载区。
2. 在应用根目录执行下方命令。脚本校验原件后生成 `ethen-fonts/`，相同输入可重复执行。遇到版本不符先核对[来源和摘要](https://github.com/EthenGod/Ethen-UI/blob/3ae04634c38f63c67251311c92e6760308984ab0/THIRD-PARTY.md)，不要跳过校验。
3. 在应用主入口加 `import './ethen-fonts/fonts.css'`（入口在 `src/` 时用 `../ethen-fonts/fonts.css`），保留原有主题 CSS 导入。构建工具须把 CSS 中的相对 URL 作为同源资源输出。不要预加载 Noto。
4. 在软件「关于」或授权信息页注明「本软件使用了 MiSans 字体」，并把 `ethen-fonts/NOTICE.txt` 的完整内容随软件提供。字体只随应用嵌入，禁止将 MiSans 作为独立资源再分发。[小米 FAQ](https://hyperos.mi.com/font/faq)
5. 离线打开成品，检查「保存 A8」分别使用 MiSans VF 和 Open Sans，再屏蔽 MiSans 验证 Noto Sans CJK SC。缺少原件时仍可用内置回退预览，不能据此认定首选字体已接入。

```sh
node node_modules/@ethengod/ui/scripts/prepare-fonts.mjs "/path/to/MiSans/可变字体/MiSansVF.ttf"
```

组件库本地展厅在源码根运行 `node scripts/prepare-fonts.mjs "/path/to/MiSansVF.ttf"` 后重新构建，展厅、交互样板和独立图标页会自动加载。无私有输入的仓库构建使用 Noto。不要把本机带字体的验收产物放进公开下载。

## 默认风格

使用 `Theme`、普通组件名称和 `styles.css`。默认蓝色强调、中性表面、常规 40px 控件；明暗默认深色，传入 `mode="system"` 跟随系统。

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

使用 `GlassTheme`、`Glass` 前缀组件和独立的 `glass.css`。按钮、字段、下拉、开关、滑块、分段选择、弹窗、抽屉与提示共用原库材质。玻璃主题可独立使用，无需在外层套默认 `Theme`。明暗默认深色，传入 `mode="system"` 跟随系统。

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
| `@ethengod/ui/glass.css` | 独立玻璃样式，包含按需动效所需的样式 |

普通入口不导入玻璃、Motion 或分栏运行时。保存请求和业务数据由应用提供。默认设置页的完整接入见 [SettingsStarter](https://github.com/EthenGod/Ethen-UI/blob/3ae04634c38f63c67251311c92e6760308984ab0/registry/settings-starter.tsx)。

## 让 AI 使用

先让 AI 读取 [AI_INTEGRATION.md](AI_INTEGRATION.md) 与 [catalog.json](catalog.json)，确认 `default` 或 `glass`。按指南更新目标项目的 `AGENTS.md` 接入小节，并独立原样加入基础界面规范。目录中的 `library` 表示风格归属，`category` 仅表示组件、主题、动效等技术类型。

```sh
npx --no-install ethen-ui find Glass
npx --no-install ethen-ui find 设置 --json
```

命令读取已安装包的目录，不联网查询。设计约定见 [DESIGN.md](DESIGN.md)，维护路径见 [PROJECT_MAP.md](https://github.com/EthenGod/Ethen-UI/blob/3ae04634c38f63c67251311c92e6760308984ab0/PROJECT_MAP.md)。

## 开发与验证

从源码构建和测试时，锁文件内开发工具的 Node.js 版本范围为 `^22.22.2 || ^24.15.0 || >=26.0.0`，其中 jsdom 31.0.1 使用这个范围。本项目用 Node 24 验证，Windows 实测 24.22.1，GitHub Actions 实测 24.22.3。22 与 26 系列仅核对了引擎声明。

在仓库根目录运行 `npm ci` 安装依赖。开发时用 `npm run dev`，检查交付版时构建并启动本机生产预览。

```sh
npm run verify
npm run review:build
npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort
```

启动后打开[默认展厅](http://127.0.0.1:4184/#default)或[液态玻璃展厅](http://127.0.0.1:4184/#glass)。在首屏体验阅读排版，或从「交互样板」打开影集。

完整构建生成 `dist/`、`out/` 和 `out/downloads/`。双击 `out/Ethen-UI-Preview.html` 可离线体验展厅与影集。单独复制此 HTML 可查看接入示例并下载两份指南；需要离线取得安装包时，同时保留旁边的 `downloads/` 目录。线上构建附 `NOTICE.txt`；离线 HTML 内嵌项目和捆绑依赖的许可。独立示例使用 `/review/` 路径。[独立示例](http://127.0.0.1:4184/review/)

`npm run verify` 运行类型检查、单测、构建、目录校验、示例编译和真实安装测试。示例从展厅、影集表单和本 README 提取，对照包的公开声明编译。

浏览器测试使用 Playwright Chromium。首次使用可运行 `npm exec -- playwright install chromium`，也可将 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指向本机 Chrome。另开终端运行 `npm run test:browser`。动效专项使用 `npm run review:motion -- http://127.0.0.1:4184/ .`。有效回放的保存位置和适用版本见[验证记录](https://github.com/EthenGod/Ethen-UI/blob/3ae04634c38f63c67251311c92e6760308984ab0/VALIDATION.md)。

## 来源与许可

项目采用 GPL-3.0-only。依赖及移植代码保留各自的来源、许可和版权声明，详见 [THIRD-PARTY.md](https://github.com/EthenGod/Ethen-UI/blob/3ae04634c38f63c67251311c92e6760308984ab0/THIRD-PARTY.md)。
