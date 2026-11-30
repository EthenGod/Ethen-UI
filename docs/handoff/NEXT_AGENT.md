# 可直接交给下一位开发者 / AI

Windows 接手分支已完成两页可操作样板。继续工作时先查看 [HANDOFF.md](../../HANDOFF.md) 开头的本地入口和 [VALIDATION.md](../../VALIDATION.md) 的本轮验证，等待 Ethen 对样板的视觉反馈。下文保留最初交接时的任务说明。

下面文本可与完整源码 ZIP 一起转交。先解压源码，不要从 GitHub main 覆盖它。

---

请接手 Ethen UI。先完整阅读根目录 HANDOFF.md、docs/handoff/ISSUES.md、AGENTS.md、PROJECT_MAP.md、docs/MAINTENANCE.md 和 VALIDATION.md，再检查真实源码。

项目目标：基于 HeroUI v3、shadcn/ui 中实际采用的分栏、Motion Primitives / Magic UI 的选定动效，以及用户 Desktop-UI-Kit 的玻璃实现，形成长期使用、方便 AI 接入的组件库。对外只有默认风格和液态玻璃风格，两套入口共用 @ethengod/ui 包。展示网站必须是组件效果展厅，页面本身也要与所选风格统一。

当前用户多次否定视觉质量；最新要求是整理项目交接。现有代码是技术基线，不是已获认可的设计。不要声称视觉完成，也不要把 45 项 jsdom 测试或构建成功当成视觉验收。

版本注意：整理前线上版本 3 对应 5ad953892ef2f01e4d9c1fd7224cfe23a167484c；GitHub EthenGod/Ethen-UI 的 main 仍是 ccca3290b7b0be93b82b7368459dca2c436ee494。以这份交接源码为起点。本次交接没有重试此前被自动审批拒绝的 GitHub 上传。旧 Desktop-UI-Kit 不应被修改。

接手后先 npm ci、npm run verify，记录自己的结果。公开类型、catalog 和实际源码是 API 依据。普通本地环境再按需执行 test:browser；受管理 Sites 环境使用支持的 preview + CUA。历史 Chromium 观测、尚未执行的 22 场景脚本和当前工程检查在文档中有区别；不要混报。

如果下一步继续设计：先对照真实参考，做默认与玻璃各一组小规模样板，覆盖按钮、输入、选择、卡片、弹窗/抽屉及相应页面外壳。说明直接采用、改编、自有部分，展示状态、明暗、窄屏与动效。先建立可验收视觉基准，再推广到全部组件，不要直接对整个网页继续堆叠 CSS。

保留已有可靠边界：普通入口不引入 Motion/玻璃/分栏运行时；两套 Theme 各管 Portal；HeroUI Modal 的配对退出时序；玻璃遮罩与镜片分离、实际动画完成后卸载、锁滚动持有至卸载；嵌套浮层共用正确宿主；减少动画和 effects=false 有可用结果；保留来源、固定 revision 与许可证。

当前展厅实际为默认 12、玻璃 10 个示例。69 个导出包含主题、hook、第三方重导出；glass 全部 experimental。高级动效和页面组合仍在包中，但当前网页未完整展示；不要编造缺失的 Glass recipes、属性或已发布的 npm 服务。

每次提交说明：改了什么、使用哪个真实来源、实际执行了哪些验证、仍有什么问题。视觉验收与工程通过分别报告。
