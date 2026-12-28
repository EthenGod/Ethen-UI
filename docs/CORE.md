# Ethen UI Core

在已有 React 19 项目中安装本地 `ethengod-ui-core-0.1.0.tgz`。只需要宿主的 React。使用浏览器组件时由宿主提供 React DOM。核心包没有第三方 UI、图标或动效运行时。完整库的 GlassTheme、浮层、字体与光学运行时不在此包中。

```jsx
import { DirectionProvider, Item, Toggle } from '@ethengod/ui-core'
import { Heart } from '@ethengod/ui-core/icons'
import { AnimatedNumber } from '@ethengod/ui-core/motion'
import '@ethengod/ui-core/styles.css'

export function Album({ count }) {
  return <div className="eu-core">
    <DirectionProvider dir="ltr">
      <Item title="山野" description={<AnimatedNumber value={count} />}
        actions={<Toggle><Heart size={16}/>收藏</Toggle>} />
    </DirectionProvider>
  </div>
}
```

用 `.eu-core` 限定颜色变量和表格样式。默认跟随系统，`data-theme="light"` 和 `data-theme="dark"` 可固定外观。请在同一个 React 树中选择同一包的方向与控件，防止跨包上下文失联。

- 主入口提供 FieldGroup、Sidebar、Command、Toggle、ToggleGroup、Collapsible、Table、Item、Typography、DirectionProvider 和 useDirection。详见随包的 `src/primitives` 声明与实现。
- `ToggleGroup required` 默认用方向键切换选项。对于会替换整个视图的操作，可设置 `activationMode="manual"`，用方向键移动焦点，再按 Enter 或空格确认。
- 图标按名字导入，默认仅作装饰。独立传达信息的图形应设置 `role="img"` 和 `aria-label`。
- 在 `@ethengod/ui-core/layout` 中导入 ResizablePanelGroup、ResizablePanel 和 ResizableHandle。数字尺寸使用像素，比例使用百分比字符串。
- 动效入口提供 MotionProvider、useReducedMotionPreference、Reveal、StaggerList、ContentTransition、AnimatedNumber 和 BorderBeam。
- GPL-3.0-only。原有改编记录随 `src/motion/SOURCES.md`、`src/motion/licenses`、`docs/licenses/shadcn-MIT.txt` 和 `LICENSE` 分发。
