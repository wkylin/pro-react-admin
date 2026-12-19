# 组件与源码清单

> 本文由 `pnpm run generate:component-catalog` 生成。统计按目录与入口文件计算，不等同于 AST 识别出的 React 函数组件数量；新增、移动或删除模块后重新生成。

## 工程规模

| 指标                          | 数量 | 统计口径                                                            |
| ----------------------------- | ---: | ------------------------------------------------------------------- |
| 应用与公共包源码文件          |  748 | 包含源码、样式、资源与配置文件                                      |
| TS/JS 源文件                  |  611 | `.ts/.tsx/.js/.jsx` 等源码扩展名                                    |
| `packages/wui-react/src` 文件 |  562 | 组件库源码、stories 与组件文档                                      |
| 组件库 TS/JS 源文件           |  393 | 组件库自身源码，不含 MDX                                            |
| 样式文件                      |   63 | Less、CSS、SCSS                                                     |
| CSS Modules                   |   57 | 文件名含 `.module.`                                                 |
| Storybook stories             |  161 | `*.stories.*`                                                       |
| TS/JS 测试文件                |  120 | 应用源码与组件库 package 下的 `*.test.*`/`*.spec.*`；不含仓库级 E2E |
| 根 package scripts            |   99 | `package.json#scripts` 命令数                                       |
| pnpm workspace 项目           |   21 | `pnpm-workspace.yaml` 中的工作区条目                                |

## 可复用模块分类

| 当前目录                                                              | 数量 | 说明                                                      |
| --------------------------------------------------------------------- | ---: | --------------------------------------------------------- |
| `apps/showcase/src/components` 与 `packages/app-shell/src/components` |   12 | 含 `index.*` 的模块目录                                   |
| `apps/showcase/src/components/stateful`                               |    0 | 含 `index.*` 的直接子目录                                 |
| `apps/showcase/src/components` 独立目录                               |    8 | 未归入现有分类目录的直接子目录                            |
| `packages/app-shell/src/auth/components` TSX 文件                     |    5 | 认证、鉴权和权限守卫相关模块                              |
| `apps/showcase/src/hooks` 与 `packages/app-shell/src/hooks`           |   48 | 含入口文件的直接 Hook 模块目录，不含聚合入口              |
| 已删除的 `src/shared/ui`                                              |    0 | 跨应用控件见 `packages/business-ui`                       |
| `packages/business-ui/src`                                            |    3 | 跨应用后台页面控件                                        |
| `packages/wui-react/src`                                              |   22 | 已进入独立源码边界的组件库模块                            |
| `packages/app-shell/src/layouts`                                      |    9 | 应用壳与直接布局组件入口                                  |
| `apps/showcase/src/pages` 页面入口                                    |   61 | 含 `index.*` 的页面模块目录（直接子目录 40）              |
| 业务域                                                                |    4 | 已建立 feature-first 入口的业务域（含 showcase 与 admin） |
| 项目入口                                                              |   10 | 含 `index.*` 的项目模块目录                               |

## 应用与壳组件入口

以下清单按当前目录统计 showcase 与 app-shell 组件。

| 模块                                           | 模块                                         | 模块                                            | 模块                                              |
| ---------------------------------------------- | -------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| `apps/showcase/src/components/AnimInViewBasic` | `apps/showcase/src/components/CustomSwitch`  | `apps/showcase/src/components/DeploymentFlow`   | `apps/showcase/src/components/DescBox`            |
| `apps/showcase/src/components/DottedStepper`   | `apps/showcase/src/components/LandingPage`   | `apps/showcase/src/components/NumberFlowFix`    | `apps/showcase/src/components/SectionNotFound`    |
| `packages/app-shell/src/components/NoMatch`    | `packages/app-shell/src/components/SafeLink` | `packages/app-shell/src/components/ScrollToTop` | `packages/app-shell/src/components/SettingDrawer` |

## Stateful 目录入口

无

## Hook 模块

| 模块                | 模块                         | 模块                 | 模块                |
| ------------------- | ---------------------------- | -------------------- | ------------------- |
| `useApiCallOnMount` | `useAsyncTip`                | `useAutoScale`       | `useBodyScrollLock` |
| `useCallbackState`  | `useCookie`                  | `useCopyToClipboard` | `useCycle`          |
| `useDebounce`       | `useElementViewportPosition` | `useErrorBoundary`   | `useEventListener`  |
| `useFetchReducer`   | `useFocus`                   | `useHover`           | `useImageUpload`    |
| `useInViewport`     | `useInitialRender`           | `useIntersection`    | `useInterval`       |
| `useIsMount`        | `useKeyPress`                | `useLocalStorage`    | `useMasonry`        |
| `useMounted`        | `useMousePosition`           | `useNetworkStatus`   | `usePersistedState` |
| `usePollingEffect`  | `usePreviousValue`           | `useRandomInterval`  | `useRect`           |
| `useRefVariable`    | `useRootClick`               | `useScript`          | `useScrollIntoView` |
| `useScrollPosition` | `useStep`                    | `useSystemTheme`     | `useTable`          |
| `useThrottle`       | `useTitle`                   | `useUnload`          | `useUpdate`         |
| `useVideo`          | `useViewport`                | `useWebsocket`       | `useWindowScroll`   |

## Shared UI 模块

无

## WUI 组件库模块

| 模块              | 模块              | 模块                | 模块                 |
| ----------------- | ----------------- | ------------------- | -------------------- |
| `AnimatedIcon`    | `HandlePanel`     | `IconFrame`         | `MinimizeHandle`     |
| `MoveChecker`     | `OneTimePasscode` | `OverflowText`      | `PortalTooltip`      |
| `ResponsiveTable` | `SafeHtml`        | `ScrollLayout`      | `ScrollableSections` |
| `SliderCaptcha`   | `VirtualKeyboard` | `WatermarkProvider` | `animation`          |
| `data-display`    | `editor`          | `forms`             | `layout`             |
| `media`           | `visualization`   |                     |                      |

## WUI 分组导出

七个分组提供下列当前组件库实现；根组件及子路径由组件库契约维护。分组不从根入口再导出，安装可选 peers 见 [npm 使用说明](../../NPM_README.md)。

### layout

入口：`@w.ui/wui-react/layout`

| 模块                | 模块          | 模块            | 模块            |
| ------------------- | ------------- | --------------- | --------------- |
| `AboutSection`      | `AlignCenter` | `AnimationTabs` | `FadeInDiv`     |
| `AutoScrollSection` | `FeatureAny`  | `FixTabs`       | `Footer`        |
| `HorizontalScroll`  | `LinearWrap`  | `MarketingHero` | `PageContainer` |
| `ScrollToTop`       | `StickyCard`  | `StickyFooter`  | `TrapezoidTabs` |

### animation

入口：`@w.ui/wui-react/animation`

| 模块                     | 模块                 | 模块              | 模块               |
| ------------------------ | -------------------- | ----------------- | ------------------ |
| `ScrollVelocity`         | `ShiftingCard`       | `ShinyText`       | `ShootingStars`    |
| `SlideButton`            | `SlideLinear`        | `SlideText`       | `Sparkles`         |
| `SparklesText`           | `Spotlight`          | `SquaresGrid`     | `StarBackground`   |
| `TagCloud`               | `TextClip`           | `TextLoader`      | `TextReveal`       |
| `ThreeDCard`             | `TypedText`          | `TypeWriter`      | `WordRotate`       |
| `FloatingIcon`           | `SocialIcon`         | `AlternatingText` | `AnimatedList`     |
| `AnimateOnScreen`        | `AnimateRipple`      | `AnimateWave`     | `AnimBackground`   |
| `AnimGroup`              | `AnimInView`         | `AnimText`        | `BackgroundBeams`  |
| `BackgroundBoxes`        | `BlurFade`           | `BlurText`        | `BorderBeam`       |
| `BreatheText`            | `ColorfulText`       | `ContactSection`  | `CubeSpinner`      |
| `DynamicBackground`      | `FlipLink`           | `FlipWords`       | `FloatAny`         |
| `GradientAnimation`      | `GradientTracking`   | `GradualSpacing`  | `InteractiveGrid`  |
| `IsometricCard`          | `LineBordered`       | `MagicTrail`      | `MemoizedStars`    |
| `MeshGradientBackground` | `Meteors`            | `MouseTrail`      | `MultiColorBorder` |
| `MultiDirectionSlide`    | `OrbitingCircles`    | `PointerMove`     | `ScratchToReveal`  |
| `ScrollAnimation`        | `AnimatedBackground` | `AnimatedGroup`   | `AnimationInView`  |

### data-display

入口：`@w.ui/wui-react/data-display`

| 模块                 | 模块              | 模块                 | 模块            |
| -------------------- | ----------------- | -------------------- | --------------- |
| `ApiStateHandler`    | `AutoLink`        | `AvatarCard`         | `ClockFace`     |
| `ContentPlaceholder` | `CopyToClipboard` | `Exception`          | `GradientStats` |
| `Loading`            | `NumberViewCard`  | `PDFExport`          | `SkeletonFix`   |
| `StaticStepper`      | `StatisticCard`   | `SvgPreview`         | `TagCard`       |
| `TextComponent`      | `TransferHistory` | `TreeList`           | `UserIP`        |
| `Watermark`          | `Word`            | `useCopyToClipboard` | `ExceptionView` |
| `Exception401`       | `Exception403`    | `Exception404`       | `Exception500`  |
| `StaticStep`         | `CodeContainer`   |                      |                 |

### forms

入口：`@w.ui/wui-react/forms`

| 模块              | 模块            | 模块             | 模块               |
| ----------------- | --------------- | ---------------- | ------------------ |
| `CheckableTags`   | `DottedStepper` | `IntervalInput`  | `LanguageSwitcher` |
| `PromptOptimizer` | `RadioInput`    | `ReactSignature` | `SmartChat`        |
| `StarRating`      |                 |                  |                    |

### media

入口：`@w.ui/wui-react/media`

| 模块               | 模块            | 模块                  | 模块          |
| ------------------ | --------------- | --------------------- | ------------- |
| `SmartVideoPlayer` | `LazyLoadImage` | `Video`               | `AutoSlider`  |
| `LogoSlider`       | `FixCarouse`    | `TestimonialCarousel` | `MusicPlayer` |
| `InteractiveBook`  | `SoundBar`      | `CompareAll`          |               |

### visualization

入口：`@w.ui/wui-react/visualization`

| 模块            | 模块            | 模块         | 模块          |
| --------------- | --------------- | ------------ | ------------- |
| `EChart`        | `EChartsCommon` | `BaseChart`  | `DonutCharts` |
| `PieNestCharts` | `PHBarChart`    | `OrgChart`   | `IconCloud`   |
| `MarkmapHooks`  | `MermaidHooks`  | `getPHColor` |               |

### editor

入口：`@w.ui/wui-react/editor`

| 模块                | 模块              | 模块        | 模块         |
| ------------------- | ----------------- | ----------- | ------------ |
| `AdvancedCodeBlock` | `CodeHighlighter` | `MdxEditor` | `ReMarkdown` |
| `SandpackBasic`     | `ScriptView`      | `ShiCode`   |              |

## Layout 模块

| 模块               | 模块        | 模块         | 模块         |
| ------------------ | ----------- | ------------ | ------------ |
| `ApplicationShell` | `FixLayout` | `fullscreen` | `primaryNav` |
| `proContent`       | `proHeader` | `proSecNav`  | `proSider`   |
| `proTabs`          |             |              |              |

## Showcase 组件目录

| 模块              | 模块           | 模块             | 模块              |
| ----------------- | -------------- | ---------------- | ----------------- |
| `AnimInViewBasic` | `CustomSwitch` | `DeploymentFlow` | `DescBox`         |
| `DottedStepper`   | `LandingPage`  | `NumberFlowFix`  | `SectionNotFound` |

## 鉴权与权限组件文件

| 模块             | 模块           | 模块               | 模块              |
| ---------------- | -------------- | ------------------ | ----------------- |
| `AuthButton`     | `AuthShowcase` | `EnterpriseSignIn` | `PermissionGuard` |
| `ProtectedRoute` |                |                    |                   |
