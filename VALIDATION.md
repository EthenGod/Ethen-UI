# v0.1.0 验证记录

验证日期：2026-11-29。开发环境为 Linux、Node.js 24.22.3、npm 11.19.1；浏览器为 Chromium 158.0.8127.0。

## 已通过的检查

| 检查 | 实际结果 |
| --- | --- |
| TypeScript | 全项目 `tsc --noEmit` 通过 |
| 行为测试 | 5 个文件、32 项通过，涵盖字段、表单、页面、主题、动效和玻璃清理 |
| 组件构建 | 5 个 ESM 入口、声明文件、已编译基础 CSS 和独立玻璃 CSS |
| Catalog | 61 个目录项与真实运行时导出一致；源码、文档、样式路径存在 |
| Registry | 2 个条目通过官方 schema；内嵌文件内容与模板一致 |
| 外部安装 | 真实 `npm pack` 产物安装到库目录外的全新项目 |
| 消费者类型 | 全部公开导出与 SettingsStarter 均在安装包上完成类型检查；CSS 导入有对应声明 |
| 消费者构建 | 基础应用、全部公开运行时入口分别完成 Vite 生产构建；消费者未配置 Tailwind 插件 |
| 模块边界 | 基础消费者实际保留 306 个模块，没有 Motion、玻璃运行时或 react-resizable-panels |
| AI 命令 | 安装包的 `ethen-ui find 设置` 能找到 SettingsPage；目录支持 JSON 输出 |
| 实际浏览器 | 12 组场景通过，页面异常、控制台错误、请求失败均为 0 |
| 离线预览 | 通过 `file://` 打开单文件 HTML，6 个区域可正常导航 |

这些数字分别表示运行时导出与测试数量，不能当作 61 个独立可视组件。基础部分为 31 个 HeroUI 组件和 10 个自有组合，其余为主题、hooks、页面、布局、动效及玻璃入口。

## 浏览器场景

- 明暗、强调色、密度与字段样式：常规字段 40px，紧凑模式 32px，边框 1px。
- 基础组件搜索、实际操作和禁用恢复。
- 设置页修改、失败保留、成功、继续编辑与重置；pending 阻止重复提交。
- 列表搜索、状态筛选、无结果、加载、失败与重试；旧重试不会覆盖新选择。
- 抽屉定位、主题继承、Esc 关闭和焦点恢复。1440px 视口下为 460px 宽并贴右；390px 与 320px 下保留 24px 左侧空间。
- 分栏键盘调整和内容导航。
- 动效操作、应用减少动态效果和系统减少动画偏好。
- 玻璃显示透明材质，启用时创建 2 个光学 filter，卸载后为 0；停用运行时保留 CSS blur 回退。
- AI 指南复制；320px、390px 的全部区域和三个页面组合；单文件离线导航。

另用完整样式单独验证了 HeroUI Button：禁用或 pending 时坐标点击、Enter 不触发回调；恢复后第一次点击正常。无 CSS 的 jsdom 人为 pointer 事件路径见组件测试注释。

## 复现

```sh
npm ci
npm run verify
npx playwright install chromium
npm run test:browser
```

已有 Chromium 可使用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chromium npm run test:browser`。浏览器脚本自行启动本地生产预览服务，也检查独立 HTML，结束时关闭服务。

运行时详细证据写入 `artifacts/`。该目录是临时验证产物，不提交；随仓库保留本记录和 `docs/verification/results.json` 摘要。

## 已知适用范围

已验证 React 19 + Vite 的 ESM 消费方式和 Chromium 浏览器。尚未做真实 Electron/Tauri 容器、Safari/Firefox、Next.js SSR、触屏设备及屏幕阅读器的完整矩阵验证。玻璃仍标记 experimental，按目标 WebView 的 backdrop-filter 支持回退。

DataListPage 是常规内存列表，不提供虚拟化或服务端分页。预览中的保存和加载是可交互演示，业务项目需要传入真实数据与请求。

预览为便于直接离线打开，把六个区域打在一起，构建有单 chunk 超过 500kB 的提示。这个演示包的大小不代表只使用基础组件的项目。基础 CSS 当前包含 HeroUI 的组件样式集合；可选 JS 不进入基础消费者，但对应 npm 依赖仍会安装。
