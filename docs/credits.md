# 素材与开发说明

项目以原作者提供的「小智协同」UX/UI 设计稿为依据。应用与公开演示页单独实现，保留项目名称、导航结构、工作台样式和流程设计。开发使用 Codex 辅助完成 React 与 TypeScript 编码、示例数据、接口、测试和浏览器验收。原项目设计职责和本次演示的实现范围分别记录在 [README](../README.md)。

- `public/project.png`、`public/project-active.png`、`public/launch.png` 和 `src/styles/canvas-grid.png` 来自原项目界面导出素材。原始画板与团队资料未随演示公开。
- `docs/screens/` 收录公开演示版在浏览器实际运行时的截图。示例人员、业务数据与操作记录均为展示用途，日期会随示例初始化时间而变化。
- 通用图标使用 Phosphor Icons。对话框、弹出层和菜单基于 Radix UI。图表使用 D3 Shape 和 Canvas 绘制，字体使用系统字体栈。依赖版本记录于 `package-lock.json`，各依赖沿用自身的许可条件。
- `src/styles/people.webp` 是为演示生成的九位虚构成年成员头像。通过 OpenAI ImageGen 生成方形九宫格图像，压缩为 576 × 576 的 WebP 图集，在前端按背景位置裁切。头像与原团队成员无对应关系。

## 头像生成提示词

```text
A single SQUARE 1:1 photographic contact sheet for an employee directory, an exact edge-to-edge 3 by 3 grid of nine different adult Chinese coworkers, 3 equal columns and 3 equal rows. Each photo is its own equal square occupying one ninth of the canvas, NO gaps, NO lines, NO text or frames or borders or rounded corners. Perfectly center one face in every cell for later circular avatar clipping. Each is a separate lifelike color studio staff headshot, with top of hair at 10% of its square, eyes at 43%, chin at 72%, and shoulders visible. Consistent soft diffused light, very pale neutral gray backgrounds, natural skin texture and real proportions. All original fictional adults with distinct facial features. Top row left to right: friendly 28-year-old woman shoulder-length wavy dark hair and white blouse, short-haired 30-year-old man in black T-shirt, 35-year-old woman in thin round glasses and blue shirt with a bun. Middle: 42-year-old man with square glasses in navy, smiling woman pixie cut and beige sweater, 27-year-old man tousled dark hair with denim shirt. Bottom: 30-year-old woman in a soft green shirt with bangs, 37-year-old man in white oxford and crew cut, smiling 39-year-old woman with short bob in a charcoal blazer. Natural tech company staff ID photography, relaxed confident expressions, varied faces. Crops at exactly 1/3 and 2/3 height and width. No lettering, signage, names, logos, props, circles, or watermarks.

```
