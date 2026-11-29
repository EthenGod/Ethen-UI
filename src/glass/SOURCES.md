# 玻璃材质来源

这部分直接保留 Desktop-UI-Kit 的材质实现，许可证为 GPL-3.0-only。

- 仓库：https://github.com/EthenGod/Desktop-UI-Kit
- 固定提交：`6e2c8a657069e7e8a73dc69a2fae6f25241def5b`
- `glass-runtime.js`：原 `src/components/glass-runtime.js`，blob `796c54e3dcf489f83b1e047b8e8cfd70a8c78697`。仅增加来源注释，保留曲面折射纹理、输入反馈、节流和清理逻辑。
- `glass-runtime.d.ts`：原声明，blob `c1e3921d2470208eebfd6460a91d5af8631f6c9f`。
- `glass-surface.css`：保留原 `src/components/glass-surface.css`，blob `c5e8bf3d447ebc20b3588a5b73557befa7f6b155`。实际构建用 `material.css`，仅增加独立根选择器作用域，不重新设计材质。
- `upstream-theme.css`：保留原 `src/theme.css`，blob `465a966bed9bec0a7f76e6c727d987162ef3b3c1`。实际构建用 `theme.css`，去除无关主题与全局根规则，保留原玻璃 token 值。
- `glass.tsx`：移植原 `src/theme.tsx` 与 `src/components/glass-surface.tsx`。独立导出 GlassTheme、GlassSurface、GlassSelection，增加 effects 开关，并响应 Ethen UI 的减少动画设置。
- 原玻璃运行时不依赖 Base UI。这里不搬入上游基础控件，也不把 HeroUI 控件标记成 dk 控件。

调色板来自原库锁定的 `@radix-ui/colors@3.0.0`（MIT）：

- 分发包：https://registry.npmjs.org/@radix-ui/colors/-/colors-3.0.0.tgz
- npm tarball SHA-1：`e8a591a303c44e503bd1212cacf40a09511165e0`
- 使用 gray、slate、blue 的明暗 CSS，保留原 sRGB 和 Display-P3 色值，只将选择器限制在 `.eu-glass-theme`。
- 完整声明：`RADIX-COLORS-LICENSE.txt`。

仅显式导入 glass 入口时加载运行时；仅导入 glass.css 时加载材质样式。CSS 降级为普通半透明/不透明表面；曲面折射取决于浏览器的 SVG backdrop-filter 支持。强制颜色、高对比度和减少透明度沿用原始回退。减少动画时停用输入动效。

## 作用域与级联

新增的材质根前缀使用 `:where(.eu-glass-theme)`，不增加原 `.dk-*` 选择器的优先级。否则基础不透明背景会压住 `@scope` 内的透明材质，基础 position 也会压住使用者的定位类。调色板选择器同样使用 `:where()`；主题 token 选择器已为零优先级。`@scope` 的根选择器不计入内部规则优先级。明确的减少动画规则保留必要的强制覆盖。
