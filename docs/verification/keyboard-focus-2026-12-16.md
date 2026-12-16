# 键盘焦点与翻页复验

基线 `61751d4a`，修正源码 `92b7a483`。Linux Chromium，深色 1234 × 1261。用 [44 个真实示例](../../scripts/design-coverage.mjs)逐个从示例导航末项按 Tab 到内容区末尾，记录实际活动元素、焦点样式和局部截图。修正后记录 121 个停靠点，含宿主控件和重复实例，比基线多两个筛选测试控件。单选、页签和列表按组进入，另用方向键检查。隐藏的浮层另行打开。非交互内容观察其所在场景，不为检查增加 tabIndex。

## 可复现的差异

- 两套分页中，当前第 2 页时 Tab 到第 3 页，旧焦点线压住相邻选中底色，边界箭头的焦点还跟图标一起变暗。现在仅图标变淡。内侧描边用 150ms 跟随键盘焦点，鼠标悬停不选页。按 Enter 后页码窗口由 1–3 换成 2–4，仍聚焦 3，描边随同一个按钮回到中间。两套实测相对起点分别为 −46 和 +46px。强制颜色、减少动效使用静态轮廓。
- PagedList 停在第 3 页，外部刷新 25 → 20 条，原先焦点掉到 body。现在第 2 页显示为当前页且获得焦点。正在筛选时输入框保留焦点。缩到 6 或 0 条仍由宿主回到「目录」。两套分页另测存活页码保焦。
- 默认 Tabs 按方向键切换后按 Tab，页签内容原先可聚焦却无可见标记。现在面板有 2px 焦点线，不改页签已有选中条。
- DataListPage 键盘触发「重试」「清除筛选」，操作随结果消失时原先回到 body。现在焦点回搜索框。鼠标点击与触摸不主动聚焦输入框。若焦点已离开即将卸载的区域，不追抢。
- 展厅「影集」在层级间原来有 6px 横跳。现在两套桌面距卡片左侧都是 33px，进入、返回、再进入各自的横纵坐标和键帽位置不变。路径只淡变末项和箭头。翻页时旧内容在读屏区域外淡出，新内容在原 status 淡入，60ms 时透明度分别约 0.38、0.49，无平移。再快速按下一页只保留最后结果。320px 分别打开系统、应用减少动效，未记录这些过渡。

## 按公开入口登记

同格列出的每个入口共用右侧场景。容器、状态、装饰和 Hook 不单独停靠。示例入口可在 `npm run review:build` 后从 `/review/` 的「巡检项目」选择。可持续执行的回归见 [展厅](../../scripts/browser-check.mjs)、[示例](../../scripts/design-fixture-review.mjs)与[分页单测](../../tests/navigation.test.tsx)。

| 公开入口 | 实际键盘路径或不适用原因 |
| --- | --- |
| Breadcrumb、GlassBreadcrumb | 链接和操作可进入，当前文字跳过。进入目录后聚焦路径，Tab 到首项 |
| Pagination、GlassPagination | Tab、Enter、Space、边界箭头、窗口换位和收缩，修正见上 |
| Kbd、GlassKbd | 静态提示，两组键帽都不截留 Tab |
| FocusSearch、GlassFocusSearch | 输入、下移、Escape，活动选项变化时焦点留在输入框 |
| SpotlightSearch、GlassSpotlightSearch | 键盘打开、结果提交、Tab 到清空按钮、清空后回输入、Escape 回触发器。空查询只有一个停靠点，Tab 可离开文档进入浏览器界面，再 Tab 回来，背景页没有获取焦点 |
| Accordion | 触发器按 Space 后保焦 |
| Avatar、Card | 媒体和容器不单独停靠，卡内关注按钮可触发 |
| Button、GlassButton | 进入、Space、等待或完成，禁用示例跳过 |
| Spinner、StatusBadge、ProgressBar、Skeleton、GlassSkeleton | 反馈和占位无独立键盘操作 |
| Checkbox、CheckboxGroup、Switch、ToggleField、GlassSwitch | Tab 到组内实际控件，Space 切换；标签和组不重复停靠 |
| Tabs | 方向键换页签，Tab 到面板，已补轮廓 |
| Slider、GlassSlider | 实际范围输入用方向键调节，焦点标记在滑块 |
| Select、SelectField、GlassSelect | Space 展开，方向键、End、Enter 提交或 Escape 取消，焦点回触发器 |
| Field、FieldGroup、Input、TextArea、TextField、GlassField | 输入与只读可停靠，禁用跳过，容器和说明不重复停靠 |
| Popover、Modal、GlassDialog | Enter 打开，Tab、反向 Tab、Escape 回触发器；玻璃也测抽屉形态 |
| Tooltip、TooltipGroup、GlassTooltip、GlassTooltipGroup | 触发器聚焦显示，组合提示交接、Escape，提示本身不进入顺序 |
| Notice、EmptyState | 状态不独立停靠，测试重试和清除动作的回焦 |
| ButtonGroup、Form | 组内按钮、保存和校验，组和表单不另停靠 |
| Chip、Description、FieldError、Label、Separator | 本例是静态标签、说明、错误和分隔，不额外聚焦 |
| ComboBox、ListBox | 输入后方向键选项、Enter 确认，复合列表不逐项 Tab |
| Radio、RadioGroup、GlassSegmented、GlassSelection | Tab 进入当前项，方向键切换，镜片不单独聚焦 |
| Theme、useTheme、useThemeContainer、GlassTheme、GlassSurface | 主题、宿主引用和材质不单独聚焦，检查内部控件 |
| AppShell、PageHeader | 跳到内容、导航和页头操作。窄屏展开后可到末项并 Escape 返回 |
| DataListPage、SearchInput | 搜索、筛选、行按钮与结果操作，已修掉焦 |
| DetailDrawer、Drawer、DialogPanel | 列表详情打开、关闭按钮、Escape 回列表；面板容器不重复停靠 |
| Panel、SettingRow、SettingsPage | 设置项中的字段、开关及可用操作，外层不截留 |
| ResizablePanelGroup、ResizablePanel、ResizableHandle | 分隔手柄方向键调整，左右内容容器不独立停靠 |
| MotionProvider、useReducedMotionPreference、Reveal、StaggerList、AnimatedNumber、ContentTransition、BorderBeam | 动效层和 Hook 不参与焦点顺序，生成下一版后按钮保焦 |

以上为浏览器焦点和渲染记录，未覆盖真实读屏软件、各平台系统键盘设置、实体触屏或所有属性组合。

## 第二轮焦点与分页反馈

从 `382fb6e` 对照 `5c182fb`，沿用上表的 44 个示例和 1234 × 1261 深色环境。两遍各记录 121 个停靠点，角色、名称及顺序一致。复验入口见[展厅焦点与滚轮检查](../../scripts/check-navigation-feedback.mjs)。

- 默认「最小用法」的双层阴影用页面底色填了 2px 间隔，放在卡片上形成黑边。主按钮和部分次按钮的静态阴影还会覆盖焦点阴影。这次把轮廓与阴影分开，复核到的 16 个默认按钮实例均有 2px 轮廓。组内按钮的线留在分段内，相邻独立按钮不会盖住轮廓。普通页签和折叠标题也去掉了实色间隔。保留副页签、输入框、开关、滑块和玻璃分段已有的焦点形状。
- Chromium 对两套卡头检查浅色、深色、强制颜色和两种减少动效。普通模式进出各有 120ms 颜色过渡，减少动效即时生效。「影集」鼠标悬停从 40 × 44px 收到 40 × 32px，可点击区域仍是 40 × 44px。
- 目录和内容原来复用同一个元素和动画名，返回后进入可能只见路径淡入。现在层级单独挂载，进入从行内方向 14px 淡入，返回反向。保留的路径首项不移位。翻页仅交叉淡化照片信息。页码窗口平移时保留的数字按槽位差移动，新增项淡入，窗口不移时选中底色滑向新位置。折行时不跨行飞移。
- Chromium、Playwright WebKit 在两套展厅实走滚轮，2 → 3 的页码位移起点为 46px，反向排版为 −46px。连发 15 个小增量只翻一页。首页向上和分页区外真实滚动页面，末页向下、缩放组合键和横向输入用可取消事件检查放行。未模拟系统实际缩放或实体触控板惯性。滚轮监听仅限展厅分页区域。两套独立分页示例及 PagedList 在 Chromium 下均不拦截滚轮。
