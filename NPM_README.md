# @w.ui/wui-react

面向 React 19 的 UI 组件库（当前 v7）：**15 个基础组件**（从根入口或单组件子路径导入）以及 **7 个扩展组件组**（共 **148 个运行时导出**，按分组子路径导入）。提供 TypeScript 类型、ESM / CommonJS 双入口和统一打包的 `style.css`。

[在线预览与组件说明](https://wkylin.github.io/pro-react-admin/storybook/) · [完整组件目录](https://github.com/wkylin/pro-react-admin/blob/main/docs/components/COMPONENT_CATALOG.md) · [源码](https://github.com/wkylin/pro-react-admin) · [反馈问题](https://github.com/wkylin/pro-react-admin/issues)

> **为何只从根入口导出 15 个基础组件？**
> 组件库共有 49 个 `peerDependencies`，其中 4 个为基础必填，其余 45 个（图表、富文本、3D、音视频、PDF、粒子动画等）全部标记为可选。将扩展组件拆分为 7 个分组入口，可确保只使用基础组件或 `layout` 时不引入重依赖，也不会在根入口触发无关 peer 报错。

## 快速开始

安装组件库及 4 个基础 peer 依赖（React 19、Ant Design 6、Framer Motion 12～14）：

```bash
pnpm add @w.ui/wui-react react@^19 react-dom@^19 antd@^6 framer-motion@^12
```

使用 npm 时，将 `pnpm add` 换成 `npm install`。

在应用入口引入一次样式：

```tsx
// main.tsx
import '@w.ui/wui-react/style.css'
```

然后按需导入组件：

```tsx
import { useState } from 'react'
import { OneTimePasscode } from '@w.ui/wui-react'

export function CodeInput() {
  const [code, setCode] = useState('')

  return <OneTimePasscode length={6} value={code} onChange={setCode} />
}
```

包支持的 Node.js 版本为 `^22.22.2 || ^24.15.0 || >=26.0.0`。组件库不包含后台应用、业务鉴权或请求客户端；涉及业务数据的组件由使用方接入自己的服务。

## 导入方式与导出总览

| 需求                 | 导入方式             | 示例                                                              |
| -------------------- | -------------------- | ----------------------------------------------------------------- |
| 使用基础组件         | 从包根路径按名称导入 | `import { OneTimePasscode } from '@w.ui/wui-react'`               |
| 单独导入一个基础组件 | 从组件子路径默认导入 | `import OneTimePasscode from '@w.ui/wui-react/one-time-passcode'` |
| 使用扩展组件组       | 从组路径按名称导入   | `import { PageContainer } from '@w.ui/wui-react/layout'`          |

扩展组件组不从包根路径导出，也没有默认导出。组件 Props 类型从对应入口导入；`ResponsiveTable` 的 `useTable` 同时从包根路径和 `responsive-table` 子路径导出。

### 15 个基础组件

| 组件                 | 适合做什么                           | 单组件子路径          |
| -------------------- | ------------------------------------ | --------------------- |
| `AnimatedIcon`       | 给现有图标添加轻量动效               | `animated-icon`       |
| `HandlePanel`        | 为内容添加带收起提手的面板外壳       | `handle-panel`        |
| `IconFrame`          | 统一图标与文字并排时的对齐           | `icon-frame`          |
| `MinimizeHandle`     | 在现有面板顶边添加独立收起提手       | `minimize-handle`     |
| `MoveChecker`        | 拖动滑块完成可见的确认步骤           | `move-checker`        |
| `OneTimePasscode`    | 输入一次性验证码或 PIN               | `one-time-passcode`   |
| `OverflowText`       | 截断溢出文字并按需显示完整内容       | `overflow-text`       |
| `PortalTooltip`      | 在可能裁剪内容的容器上显示提示层     | `portal-tooltip`      |
| `ResponsiveTable`    | 展示本地或远程数据，支持分页与选择   | `responsive-table`    |
| `SafeHtml`           | 清理 HTML 字符串后显示内容           | `safe-html`           |
| `ScrollLayout`       | 组合固定头部、滚动内容与底部         | `scroll-layout`       |
| `ScrollableSections` | 让区块导航与滚动位置同步             | `scrollable-sections` |
| `SliderCaptcha`      | 提供拼图滑块的前端验证交互           | `slider-captcha`      |
| `VirtualKeyboard`    | 提供可选的屏幕数字键盘与 QWERTY 键盘 | `virtual-keyboard`    |
| `WatermarkProvider`  | 为指定容器的内容添加文字水印         | `watermark-provider`  |

组件的可交互示例、Props 含义和使用注意见 [Storybook](https://wkylin.github.io/pro-react-admin/storybook/)。

### 7 个扩展组件组（148 个运行时导出）

| 组路径：`@w.ui/wui-react/…` | 导出数 | 用途                        | 代表导出                                        |
| --------------------------- | -----: | --------------------------- | ----------------------------------------------- |
| `layout`                    |     16 | 页面结构、导航与标签页      | `PageContainer`、`FixTabs`、`Footer`            |
| `animation`                 |     64 | 文字、背景与交互动效        | `FlipLink`、`MagicTrail`、`Sparkles`            |
| `data-display`              |     30 | 列表、状态、导出与水印      | `TreeList`、`PDFExport`、`Watermark`            |
| `forms`                     |      9 | 输入、签名与聊天交互        | `IntervalInput`、`ReactSignature`、`SmartChat`  |
| `media`                     |     11 | 音视频、轮播与电子书 / 漫画 | `MusicPlayer`、`Video`、`InteractiveBook`       |
| `visualization`             |     11 | 图表、思维导图与 Mermaid    | `EChart`、`MarkmapHooks`、`MermaidHooks`        |
| `editor`                    |      7 | Markdown、代码与在线编辑    | `MdxEditor`、`CodeHighlighter`、`SandpackBasic` |

```tsx
import { PageContainer } from '@w.ui/wui-react/layout'
import { TreeList } from '@w.ui/wui-react/data-display'
```

完整导出清单见 [COMPONENT_CATALOG.md](https://github.com/wkylin/pro-react-admin/blob/main/docs/components/COMPONENT_CATALOG.md)。

## 按需安装可选依赖

只用 15 个基础组件或 `layout` 时，**无需安装本节任何依赖**。其余分组的 peer 分为两类：

- **导入组即静态依赖**：从该组入口导入任意导出时，bundler 都会解析这些依赖（如从 `media` 仅导入 `LazyLoadImage` 仍需 `video.js`、`i18next`、`react-i18next`）。
- **按需懒加载依赖**：独立打包在动态 chunk 中，只有用到对应组件或功能时才会加载。

| 分组            | 导入组即静态依赖                                                                                         | 按需懒加载依赖（对应组件/功能）                                                                                                                | 类型/构建期/历史声明                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `layout`        | 无                                                                                                       | 无                                                                                                                                             | —                                                                                      |
| `animation`     | `motion`、`@react-spring/web`、`@tsparticles/react`                                                      | `@tsparticles/slim`（`Sparkles`）                                                                                                              | `@tsparticles/engine`（仅类型引用）                                                    |
| `data-display`  | 无                                                                                                       | `html2canvas`、`jspdf`（`PDFExport` 发起导出时）                                                                                               | —                                                                                      |
| `forms`         | `@uiw/react-signature`、`react-markdown`、`rehype-highlight`、`remark-breaks`、`remark-gfm`              | 无                                                                                                                                             | `highlight.js`（CSS 已打包进 `dist/style.css`）                                        |
| `media`         | `video.js`、`i18next`、`react-i18next`                                                                   | `hls.js`（`SmartVideoPlayer` 播放 HLS）；`pdfjs-dist`（`InteractiveBook` PDF）；`@react-three/fiber`、`three`（`InteractiveBook` 3D 精装封面） | —                                                                                      |
| `visualization` | `echarts`                                                                                                | `markmap-lib`、`markmap-view`（`MarkmapHooks`）；`mermaid`（`MermaidHooks`）                                                                   | —                                                                                      |
| `editor`        | `@codesandbox/sandpack-react`、11 个 `@tiptap/*`（精确 `3.31.4`）、Markdown 与代码高亮依赖（见下方命令） | 无                                                                                                                                             | `@tiptap/core@3.31.4`（仅类型）；`highlight.js`（CSS 已打包）；`katex`（公式样式可选） |

以下命令使用与 [packages/wui-react/package.json](https://github.com/wkylin/pro-react-admin/blob/main/packages/wui-react/package.json) 声明一致的版本范围；项目已有兼容版本时无需重复安装。

### 动画组 (`animation`)

```bash
# 导入组即需
pnpm add motion@^12 @react-spring/web@^10 @tsparticles/react@^4.4
# 使用 Sparkles 时按需安装（@tsparticles/engine 为类型引用，按需安装）
pnpm add @tsparticles/slim@^4.4 @tsparticles/engine@^4.4
```

### 数据展示组 (`data-display`)

仅使用 `PDFExport` 的导出功能时需要安装（导入组中其他组件无需安装）：

```bash
pnpm add html2canvas@^1.4.1 jspdf@^4.2.1
```

### 表单组 (`forms`)

```bash
pnpm add @uiw/react-signature@^1.3.5 react-markdown@^10 \
  rehype-highlight@^7 remark-breaks@^4 remark-gfm@^4
# 可选（若需与 package.json peer 声明完全对齐）
pnpm add highlight.js@^11
```

### 媒体组 (`media`)

```bash
# 导入组即需
pnpm add video.js@^8.24.1 i18next@^26 react-i18next@^17
# 按需：SmartVideoPlayer 播放 HLS
pnpm add hls.js@^1.7.3
# 按需：InteractiveBook 读取 PDF
pnpm add pdfjs-dist@^6.3.289
# 按需：InteractiveBook 3D 精装封面
pnpm add @react-three/fiber@^9 three@^0.180.0
```

使用 `Video` 时，还需在浏览器入口引入播放器样式：

```tsx
import 'video.js/dist/video-js.css'
```

### 可视化组 (`visualization`)

```bash
# 导入组即需
pnpm add echarts@^6.1.0
# 按需：MarkmapHooks
pnpm add markmap-lib@^0.18.12 markmap-view@^0.18.12
# 按需：MermaidHooks
pnpm add mermaid@^12.1.0
```

### 编辑器组 (`editor`)

`package.json` 将全部 12 个 `@tiptap/*` 锁定为精确版本 **`3.31.4`**（不要加 `^`，以免拉到新 minor 触发 peer 不匹配）：

```bash
pnpm add @codesandbox/sandpack-react@^2.20.0 \
  @tiptap/core@3.31.4 @tiptap/react@3.31.4 @tiptap/starter-kit@3.31.4 \
  @tiptap/extension-code-block-lowlight@3.31.4 @tiptap/extension-image@3.31.4 \
  @tiptap/extension-link@3.31.4 @tiptap/extension-placeholder@3.31.4 \
  @tiptap/extension-table@3.31.4 @tiptap/extension-task-item@3.31.4 \
  @tiptap/extension-task-list@3.31.4 @tiptap/extension-text-align@3.31.4 \
  @tiptap/extension-underline@3.31.4 \
  lowlight@^3.3.0 marked@^18.1.0 prism-react-renderer@^2.4.1 \
  react-markdown@^10 rehype-highlight@^7 rehype-katex@^7.0.1 \
  remark-breaks@^4 remark-gfm@^4 remark-math@^6.0.0 shiki@^4.5.0 turndown@^7.2.4
# 可选：渲染数学公式样式时需引入 katex/dist/katex.min.css
pnpm add katex@^0.19.0
```

## 使用前留意

- **远程数据与鉴权：**`ResponsiveTable` 的远程请求应通过 `requestLib` 或 `fetchData` 接入业务客户端；`autoLoad` 默认关闭。`TreeList` 和 `UserIP` 也由调用方提供加载函数或数据。
- **验证结果：**`MoveChecker` 和 `SliderCaptcha` 提供前端交互；需要做安全判断时，由服务端验证结果。
- **VirtualKeyboard 接入约定：**`VirtualKeyboard` 只发出 `input`、`paste`、`backspace`、`next` 和 `close` 动作，不会直接修改 DOM 输入框。接入页面负责当前焦点、受控值、光标选区和校验；仅在该键盘显示时把目标输入框设为 `inputMode="none"`。密码遮挡仍由输入框的 `type="password"` 控制。
- **交互语义：**`RadioInput` 是只读的视觉指示器；需要用户选择时使用可交互的表单控件。
- **内容与资源：**`SafeHtml` 会清理 HTML，但仍需按业务检查允许的标签、属性和 URL。`Watermark` 是会返回清理函数的命令式 API，使用后应调用该函数移除水印。
- **EPUB、CBZ 和 CBR** 可通过 `<InteractiveBook bookFile={fileOrUrl} />` 打开。EPUB 章节按书页尺寸排版，保留段落间的插图和图注。漫画图片按文件名自然排序。`fflate` 和 `unrarit` 随组件包安装，在读取相应格式时加载。
- **书籍附页**可通过 `design.frontMatter.sections`、`design.backMatter.sections` 选择。前后环衬和内封可在 `design.bindingPages` 中逐页设为 `false`，页内导航按钮由 `design.actions` 控制。已有扉页和目录的电子书可用 `design={{ generatedPages: false }}` 直接阅读原书。
- **PDF 阅读与 3D 封面：**`InteractiveBook` 的 PDF worker 由应用创建或沿用宿主配置，worker 文件版本应与 `pdfjs-dist` 版本一致；卸载后由创建方销毁。3D 精装封面会按需加载 `@react-three/fiber` 和 `three`，运行时动态加载失败时会自动回退。配置示例见 [InteractiveBook 文档](https://github.com/wkylin/pro-react-admin/blob/main/packages/wui-react/src/media/InteractiveBook/InteractiveBook.mdx)。
- **编辑器内容与样式：**`MdxEditor` 编辑的是 Markdown，并不执行 MDX 组件代码。示例和更多边界见 [MdxEditor 文档](https://github.com/wkylin/pro-react-admin/blob/main/packages/wui-react/src/editor/MdxEditor/MdxEditor.mdx)。`ReMarkdown` 使用 `rehype-katex` 渲染公式时，请在应用入口引入 `katex/dist/katex.min.css`。

## 更多资料

- [Storybook：可交互示例、Props 说明和注意事项](https://wkylin.github.io/pro-react-admin/storybook/)
- [完整组件与分组导出目录](https://github.com/wkylin/pro-react-admin/blob/main/docs/components/COMPONENT_CATALOG.md)
- [包声明：准确的 peer 版本范围](https://github.com/wkylin/pro-react-admin/blob/main/packages/wui-react/package.json)
- [MIT 许可证](https://github.com/wkylin/pro-react-admin/blob/main/LICENSE)
