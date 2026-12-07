# 图标动效的触发与验收

两套展厅沿用现有线性图标的造型。动效按图形表达的动作分配，而不是给所有 SVG 套一个悬停缩放。

| 场景 | 可观察的变化 |
| --- | --- |
| 添加、收藏、保存、复制、下载、完成 | 加号回应按下，心形保留选中填充。保存只动槽口，复制分开两张纸，下载只动箭头，完成先画左短笔，再画右长笔。 |
| 打开、关闭、导航 | 外链沿右上角移动，翻页箭头跟随方向，展开角向外，侧栏边框不动。关闭符号收紧；首页标记的中笔轻微回收。 |
| 风格、主题、帮助和代码 | 图层分开、水滴下落、太阳光线舒展、月牙转向、书页打开、代码括号移动。 |
| 搜索和类别 | 搜索输入聚焦镜片，清空符号收紧。搜索结果仅当前选项响应。用上下键检查按钮指针、文本光标、开关、筛选、分页、滑轨、卡片、提示、窗口、抽屉、通知、折叠、分栏及占位线的实际笔画。 |
| 音量、亮度、无线连接、同步 | 音波、光线、信号弧和云随当前值或开关变化。图标不代替数值、标签或选中语义。 |
| 标签页、通知、空列表 | 进入新内容时只做一次短过渡。文件行出现、文件夹展开、状态符号显现；不会空闲循环。 |
| 展开指示、复选框和禁用状态 | 展开箭头沿实际开合旋转；复选框沿用控件的勾选笔画。锁定标识、静态分栏标签不作悬停按钮处理。等待转圈略微加速、减速；首尾速度连续，不冒充确定进度。 |

动画只作用于图标或其笔画，不移动命中区或文字。系统和站内开启“减少动态效果”时，直接显示选中值、确认笔画或等待文字。没有新增动画库、计时器、逐帧 JS 或外部素材。浏览器回归入口为 `scripts/check-icon-vocabulary.mjs`、`scripts/check-semantic-icon-motion.mjs` 和 `scripts/check-gallery-icon-states.mjs`。

参考：[Apple SF Symbols](https://developer.apple.com/design/human-interface-guidelines/sf-symbols)、[Animate UI Lucide](https://animate-ui.com/docs/icons/lucide-icons) 和 [pqoqubbw/icons](https://github.com/pqoqubbw/icons)。参考的是按意图选择动作、分别移动笔画的思路；未移植第三方动画实现。


## 逐图复核

下表列出 `src/` 与 `preview/` 直接使用的全部 52 个 Lucide 图形。同一个图形可随用途改变反馈，例如搜索图标需要跟随焦点，分栏里的文档图标只是标签。业务自行传入的图标不套用全局悬停动画。

| 图形 | 动作与曲线 |
| --- | --- |
| ArrowLeft、ArrowRight、ArrowUpRight、Maximize2、PanelRightOpen、PanelRight | 导航箭头沿目标方向缓出；展开角向外，侧栏分隔线朝面板打开方向移动。原地执行的「轻量」不显示前进箭头。 |
| Plus、Heart、Save、Copy、Download、RotateCcw、X | 增加/收藏回应按下，保存槽下沉，复制页分离，下载箭头进入固定托盘，重置逆转，关闭符号收紧。笔画分开缓入、缓出；收藏状态另外保留填充。 |
| BookOpen、Code2、Layers2、Droplets、Sun、Moon、Menu、Info | 书页绕书脊打开，代码括号分开，图层、水滴、日月和工具栏分别回应对应的入口。信息符号移动内部笔画；无状态变化时不循环。 |
| Search、SearchX、Inbox、FileText、Folder、Layers、Palette、Sparkles | 搜索镜片随焦点。找不到匹配项时只显出叉的两笔，不动镜片和把手；列表本来就是空的则显示收件箱。文件、文件夹及收藏内容随新面板短暂进入。 |
| TextCursorInput、MousePointer2、ToggleLeft、ListFilter、PanelsTopLeft、GalleryHorizontalEnd、SlidersHorizontal、WalletCards、MessageCircle、AppWindow、Bell、ListCollapse、Columns2、Rows3 | 搜索键盘选中项用对应的指针、光标、滑钮、筛选线、分页、铃铛或分隔笔画做一次缓动；离开后回位，不移动文字与命中区。 |
| Cloud、Wifi、Volume2 | 云和信号随开关，音波随数值；亮度另复用 Sun。数值到笔画亮度的映射不是动画曲线；时间过渡使用缓出，减少动态效果时仍直接显示正确数值。 |
| ChevronDown、CircleAlert、TriangleAlert、CircleCheck、LoaderCircle、Lock | 展开指示随实际开合；错误/提醒只显出符号；成功圈固定，对勾从左短笔走向右长笔。等待时连续变速，取消或完成时停转。禁用锁保持静止。 |

另查了自绘 E 标记、确认勾和玻璃关闭键，以及展厅使用的 HeroUI 复选勾、展开指示、关闭键与 Spinner。锁、分栏标签、壁纸和光学遮罩不是按钮。减少动态效果时不为它们新增动效。

### 怎么复验

- `npm run test:browser` 的 `gallery-contextual-icon-motion` 在真实展厅逐一切换默认 13 项、玻璃 11 项搜索结果，并检查笔画、缓动、Wi-Fi、同步、音量和亮度。搜索无匹配时核对叉的两笔、镜片和把手；成功提示核对圈和笔顺。
- 从两套「交互样板」分别切到「等待」。浏览器取等待图标一圈的四分之一、二分之一和四分之三角度，排除匀速和仅换了函数名称的情况。开启系统或站内减少动态效果后，控件仍显示等待状态，但不持续转动。
- 同组的语义与导航用例覆盖鼠标、键盘、触屏模拟、收藏与重复确认。导出的 DataListPage 用 `tests/recipes.test.tsx` 区分「列表为空」和「筛选无结果」。这些不是 Windows、Safari 或实体触屏的测试。
