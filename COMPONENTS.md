# 组件手册

从 `@ethengod/ui` 导入，入口导入一次 `@ethengod/ui/styles.css`，用 Theme 包住应用。机器索引见 catalog.json。

## Theme

属性：`mode="system|light|dark"`，`density="comfortable|compact"`，`accent="indigo|teal|rose"`，`motion="system|reduced"`。默认跟随系统、舒适密度、indigo。切换不重挂载子项。嵌套主题独立，React Aria 浮层继承最近的主题。

## 常用自有组合

| 名称 | 接口与使用场景 |
| --- | --- |
| Field | `label`、`description?`、`error?`、`value/onValueChange` 或 `defaultValue`。接收 name、type、isRequired、isDisabled 等 TextField 属性，ref 指向输入框。 |
| ToggleField | `label`、`description?`、`isSelected/onChange` 或 `defaultSelected`、`name`、`isDisabled`。开关与文案完整组合。 |
| SelectField | `label`、`items=[{id,label,description?,isDisabled?}]`、`value/onValueChange`、`description?`、`error?`、`name`。单选值为 string 或 null。 |
| SearchInput | `value/onValueChange`、`label?`、`placeholder?`，提供可访问名称和清空操作。 |
| Panel | `title?`、`description?`、`action?`、`children`、`headingLevel?`。相关内容的分组面板。 |
| SettingRow | `title`、`description?`、`children`。children 可为函数，接收 labelId 和 descriptionId，供控件关联文字。 |
| StatusBadge | `tone="neutral|info|success|warning|danger"` 与 children。显示短状态，保留文字。 |
| Notice | `tone="info|success|warning|danger"`、`title?`、`children`、`action?`。错误为 alert，其余为 status。 |
| EmptyState | `title`、`description?`、`icon?`、`action?`。用于无内容或无结果。 |
| PageHeader | `eyebrow?`、`title`、`description?`、`actions?`。页面标题与主操作。 |

```tsx
<Field label="名称" name="name" value={name} onValueChange={setName} error={nameError} />
<ToggleField label="自动连接" name="autoConnect" isSelected={enabled} onChange={setEnabled} />
<SelectField label="分组" items={[{id:'work',label:'工作'}]} value={group} onValueChange={setGroup} />
```

## HeroUI 原始组件

以下 31 个名称保留 HeroUI v3 的真实 API：Accordion、Avatar、Button、ButtonGroup、Card、Checkbox、CheckboxGroup、Chip、ComboBox、Description、Drawer、FieldError、Form、Input、Label、ListBox、Modal、Popover、ProgressBar、Radio、RadioGroup、Select、Separator、Skeleton、Slider、Spinner、Switch、Tabs、TextArea、TextField、Tooltip。

Button 使用 onPress、isDisabled、isPending。需要复杂组合时查安装版本的 `node_modules/@heroui/react/docs/components/`。常规字段优先使用上表的完整组合，避免遗漏标签和错误语义。

## 可调整分栏

从 `@ethengod/ui/layout` 导入 ResizablePanelGroup、ResizablePanel、ResizableHandle。来自 shadcn/ui，使用 react-resizable-panels v4。

```tsx
<ResizablePanelGroup orientation="horizontal">
  <ResizablePanel defaultSize="35%" minSize="20%">列表</ResizablePanel>
  <ResizableHandle withHandle aria-label="调整列表宽度" />
  <ResizablePanel minSize="30%">详情</ResizablePanel>
</ResizablePanelGroup>
```

比例使用百分比字符串。拖动与键盘行为由底层库处理。

## 动效

从 `@ethengod/ui/motion` 导入。MotionProvider 统一偏好；Reveal 用于出现；StaggerList 用于短列表；AnimatedNumber 用于数值变化；ContentTransition 用于状态交接；BorderBeam 是可选装饰。

源码与类型位于 `src/motion/`，已随包提供。来源、改动和许可见 `src/motion/SOURCES.md`。不要同时让基础组件与外层动效控制同一节点的 transform 和退出时机。

## 玻璃

从 `@ethengod/ui/glass` 导入 GlassTheme、GlassSurface，并导入 `@ethengod/ui/glass.css`。GlassTheme 的 mode 支持 system、light、dark。该入口迁入 Desktop UI Kit 的原始材质算法，源文件和版本见 `src/glass/SOURCES.md`。

GlassTheme 的 `effects={false}` 关闭指针与光学运行时，保留静态材质。需要移动选中层时使用 GlassSelection：放在按钮组容器内，按钮以 `aria-selected` 或 `aria-checked` 标记选中项；容器需要 `position: relative`。浏览器支持决定曲面折射效果，整个 glass 目录标记为 experimental。

玻璃在有颜色、纹理或图形的背景上更容易观察折射。特殊浏览器能力和效果降级以实际环境验证为准。原材质保留 dk- 内部类名，调用方不要依赖这些内部选择器。
