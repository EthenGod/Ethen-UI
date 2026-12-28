<p align="center">
  <img src="https://raw.githubusercontent.com/EthenGod/Ethen-UI/b544125552639f1e471100214553f73d59e33131/docs/readme/ethen-ui.svg" alt="">
</p>
<h1 align="center">Ethen UI</h1>
<p align="center">React 19 组件库 · 两种界面风格<br>试用组件，查看代码，下载接入包</p>
<p align="center">
  <a href="https://ethengod.github.io/Ethen-UI/#default"><img src="https://raw.githubusercontent.com/EthenGod/Ethen-UI/0d2827a56178ade0200e6a9f89a8a21fb03eac55/docs/readme/default.svg" alt="打开默认展厅"></a>
  <a href="https://ethengod.github.io/Ethen-UI/#glass"><img src="https://raw.githubusercontent.com/EthenGod/Ethen-UI/0d2827a56178ade0200e6a9f89a8a21fb03eac55/docs/readme/glass.svg" alt="打开液态玻璃展厅"></a>
</p>
<p align="center">
  <a href="#安装">安装</a> · <a href="COMPONENTS.md">组件手册</a> · <a href="AI_INTEGRATION.md">AI 接入</a> · <a href="DESIGN.md">设计规范</a>
</p>

## 安装

1. 准备支持 ESM、JSX 和 CSS 导入的项目，使用 Node.js ≥ 22.12、React 19 和 React DOM 19。样式已编译，无需配置 Tailwind。
2. 在[展厅](https://ethengod.github.io/Ethen-UI/)打开「接入项目」下载组件包，放入项目的 `vendor/`。展厅和主线分别更新。需要某个提交的组件时，请用该提交的[源码打包](#开发与验证)，再核对包内的 `catalog.json`。项目尚未发布到 npm。
3. 在目标项目根目录安装，按实际文件名替换下面的包名。

```sh
npm install ./vendor/ethengod-ui-0.1.0.tgz
```

将 tar 包和锁文件一起提交，方便其他开发机和 CI 运行 `npm ci`。替换同版本的包后也要重新执行安装命令。源码、类型和指南均在 `node_modules/@ethengod/ui/`。

## 选择风格

在应用入口导入一次对应的样式。两套主题都默认深色，示例用 `mode="system"` 跟随系统。示例中的「保存」仅演示反馈，实际保存逻辑由应用提供。中文首选 MiSans，请在构建前完成[字体接入](#在接入项目内置字体)。

### 默认风格

从 `@ethengod/ui` 导入组件和 `Theme`，样式用 `@ethengod/ui/styles.css`。`Field` 通过 `onValueChange` 直接返回文本。

<details>
<summary>展开默认风格设置表单示例</summary>

```tsx
import { useState } from 'react'
import {
  Theme, Field, ToggleField, Button, type ColorMode,
} from '@ethengod/ui'
import '@ethengod/ui/styles.css'

export function DefaultPreferences(
  { mode = 'system' }: { mode?: ColorMode } = {},
) {
  const [name, setName] = useState('Ethen')
  const [message, setMessage] = useState('')
  return (
    <Theme mode={mode}>
      <div style={{
        display: 'grid', gap: 16, padding: 24, maxWidth: 420,
      }}>
        <Field label="显示名称" value={name} onValueChange={setName} />
        <ToggleField label="启用通知" defaultSelected />
        <Button onPress={() => setMessage(`已保存：${name}`)}>保存</Button>
        <span role="status">{message}</span>
      </div>
    </Theme>
  )
}
```

</details>

### 液态玻璃风格

从 `@ethengod/ui/glass` 导入组件和 `GlassTheme`，样式用 `@ethengod/ui/glass.css`。`GlassField` 接收输入事件，开关使用 `defaultChecked`。其他差异见[接口对照](COMPONENTS.md#两套接口不要混用)。

<details>
<summary>展开液态玻璃设置表单示例</summary>

```tsx
import { useId, useState } from 'react'
import {
  GlassTheme, GlassSurface, GlassField, GlassSwitch, GlassButton,
} from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function GlassPreferences(
  { mode = 'system' }: { mode?: 'light' | 'dark' | 'system' } = {},
) {
  const id = useId()
  const [name, setName] = useState('Ethen')
  const [message, setMessage] = useState('')
  return (
    <GlassTheme mode={mode} style={{ padding: 24 }}>
      <GlassSurface style={{
        display: 'grid', gap: 16, padding: 24, maxWidth: 420,
      }}>
        <GlassField label="显示名称" value={name}
          onChange={event => setName(event.currentTarget.value)} />
        <div style={{
          display: 'flex', alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <label htmlFor={id}>启用通知</label>
          <GlassSwitch id={id} label="启用通知" defaultChecked />
        </div>
        <GlassButton onPress={() => setMessage(`已保存：${name}`)}>
          保存
        </GlassButton>
        <span role="status">{message}</span>
      </GlassSurface>
    </GlassTheme>
  )
}
```

</details>

折射效果取决于浏览器的绘制能力。需要静态材质时，用 `<GlassTheme effects={false}>` 关闭可选运行时。

## 在接入项目内置字体

两套样式随包提供 Open Sans、Noto Sans Mono 拉丁可变字体和完整的 Noto Sans CJK SC Regular 回退字库。**MiSans 需单独获取**。开发机和私有 CI 使用同一官方原件，用户无需安装字体。

1. 阅读[小米官方许可](https://hyperos.mi.com/font/download)，下载简体中文 MiSans。将 `MiSans/可变字体/MiSansVF.ttf` 保存在仓库外。禁止转换、裁剪或把原件放入公共仓库、接入包和下载区。
2. 在目标项目根目录执行以下命令。脚本校验原件并生成 `ethen-fonts/`，可重复执行。版本不符时核对[来源和摘要](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/THIRD-PARTY.md#界面字体)。

   ```sh
   node node_modules/@ethengod/ui/scripts/prepare-fonts.mjs "/path/to/MiSans/可变字体/MiSansVF.ttf"
   ```

3. 保留主题样式，在根入口添加 `import './ethen-fonts/fonts.css'`。入口在 `src/` 时改用 `../ethen-fonts/fonts.css`。构建时将相对 URL 输出为同源资源，按需加载 Noto，勿预加载整个回退字库，运行时不访问外部字体服务。
4. 在「关于」或授权页注明「本软件使用了 MiSans 字体」，随软件提供完整的 `ethen-fonts/NOTICE.txt`。仅限随应用嵌入，禁止单独再分发。参见[小米 FAQ](https://hyperos.mi.com/font/faq)。
5. 离线检查「保存 A8」的实际字体，中文应使用 MiSans VF，拉丁文字使用 Open Sans。屏蔽 MiSans 后确认中文回退到 Noto Sans CJK SC。

## 技术入口

按需导入以下模块。默认入口不加载玻璃、分栏或 Motion 运行时。

- `@ethengod/ui/recipes` 提供应用外壳、设置页、数据列表和详情抽屉。参见 [SettingsStarter](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/registry/settings-starter.tsx)。
- `@ethengod/ui/layout` 提供可调整分栏。页面组合与分栏使用默认样式。
- `@ethengod/ui/motion` 提供入场、内容过渡和连续数字动效，两套主题均含所需样式。

[分页导航](COMPONENTS.md#分页导航)包含两套风格的路径、页码与按键提示。默认风格的本地列表可从 [PagedList](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/registry/paged-list.tsx) 开始。

## 让 AI 使用

先读 [AI 接入指南](AI_INTEGRATION.md) 和 [组件目录](catalog.json)。用 `library` 确定 `default` 或 `glass`，用 `category` 查技术类型。保留目标项目原有的 `AGENTS.md` 规则，按指南更新接入小节，再独立原样追加基础界面规范。

以下命令离线查询已安装的组件目录。

```sh
npx --no-install ethen-ui find Glass
npx --no-install ethen-ui find 表格 排序 --json
npx --no-install ethen-ui find 设置 --json
```

## 开发与验证

源码开发推荐 Node.js 24，锁文件要求 `^22.22.2 || ^24.15.0 || >=26.0.0`。在仓库根目录运行以下命令。

```sh
npm ci
npm pack
```

用 `npm run dev` 开发。要在本地展厅、样板和图标页使用 MiSans，先执行 `node scripts/prepare-fonts.mjs "/path/to/MiSansVF.ttf"` 再构建。未提供原件时使用 Noto。不要公开带私有字体的验收产物。

<details>
<summary>构建展厅、离线预览与浏览器测试</summary>

```sh
npm run verify
npm run review:build
npm exec -- vite preview --host 127.0.0.1 --port 4184 --strictPort
```

`verify` 包含类型检查、单测、构建、目录校验、示例编译和独立项目安装。启动后可打开[默认展厅](http://127.0.0.1:4184/#default)、[玻璃展厅](http://127.0.0.1:4184/#glass)和[独立示例](http://127.0.0.1:4184/review/)。

双击 `out/Ethen-UI-Preview.html` 可离线使用展厅、影集与接入指南。离线下载组件包时保留同级 `downloads/`。线上构建附 `NOTICE.txt`，离线 HTML 内嵌许可。

另开终端运行以下命令。已有 Chrome 时可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 跳过安装。

```sh
npm exec -- playwright install chromium
npm run check:consumer -- --browser
npm run test:browser
npm run review:motion -- http://127.0.0.1:4184/ .
```

</details>

[项目地图](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/PROJECT_MAP.md) · [验证记录](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/VALIDATION.md)

## 来源与许可

项目采用 [GPL-3.0-only](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/LICENSE)。依赖和移植代码的版权及许可见[第三方声明](https://github.com/EthenGod/Ethen-UI/blob/42e904637cce7e05b110c6a516791dea5a0c0137/THIRD-PARTY.md)。
