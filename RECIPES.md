# 页面组合

从 `@ethengod/ui/recipes` 导入，在外层使用 Theme，并导入基础 styles.css。组合不请求业务 API、不保存账号或应用状态。

## AppShell

`brand`、`items=[{id,label,icon?,badge?}]`、`activeItem`、`onNavigate(id)`、`header?`、`footer?`、`children`。

用于应用侧栏与内容区。调用方把导航回调连接到路由或页面状态。窄窗显示可打开和关闭的导航。

## SettingsPage

`title`、`description?`、`dirty`、`pending`、`onSave(event)`、`onReset()`、`saveError?`、`savedMessage?`、`children`。

内部已经有 form。children 放 Panel、Field、ToggleField 等内容，不再嵌套 form。值和请求由调用方控制；组件阻止未更改与重复提交。保存失败时保留值，展示 saveError；只有业务请求成功后，调用方才更新已保存快照。

完整源码示例：[registry/settings-starter.tsx](registry/settings-starter.tsx)。

## DataListPage

使用泛型 T。必需项包括 `title`、`items`、`getKey(item)`、`getSearchText(item)`、`renderItem(item)`、`search`、`onSearchChange` 和 `onSelect`。可选项包括 `description`、`filter`、`loading`、`refreshing`、`error`、`onRetry`、`selectedKey`、`actions` 和空状态文案。

filter 包含 `value`、`onChange`、`options=[{id,label}]`、`getValue(item)` 和可选 `allValue`。组件按搜索文字和筛选值展示数据，不伪造服务端请求。大数据集应在业务侧接入分页或虚拟化，当前版本适用于一般规模的列表。

首次加载和切换数据集使用 `loading`，用骨架替换旧行。仍可操作当前数据时，保留 `items` 并传 `refreshing`，状态行提示更新中，搜索、筛选和行按钮继续可用。增量数据到达时用新数组和稳定的 `getKey` 更新。无数据时刷新显示骨架，`loading` 和 `error` 优先于后台更新。组件不缓存旧记录。调用方负责丢弃过期请求，移除已失效的行和选中键。

renderItem 返回行内展示内容。行选择由 onSelect 处理，不在已经可点击的行内塞入另一个按钮。

## DetailDrawer

`open`、`onOpenChange`、`title`、`description?`、`children`、`footer?`。

独立受控抽屉，可由列表选中项打开。使用 HeroUI 的浮层、焦点和关闭逻辑，并继承 Theme 的 Portal 容器。业务应用负责关闭时是否丢弃未保存编辑等产品规则。

## 状态验收

设置页：更改、重置、提交中、失败、成功、继续编辑。列表页：搜索结果、无结果、空数据、加载、失败重试、详情开关。检查窄窗、键盘、明暗和减少动态效果。
