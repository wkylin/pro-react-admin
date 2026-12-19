# 根目录 src 收口：应用残留回迁与公共内核入包

日期：2026-12-19

## 意图

根目录 `src/` 在应用拆分后仍混有三类内容：跨应用公共内核、只属于某个应用的残留、空目录和占位入口。本轮把各应用自己的代码搬回对应应用，把公共内核按现有包边界收进 `packages/`，并删除空目录和占位入口。完成后，应用只通过包的公开接口使用公共能力，根目录不再充当隐含应用源码根。

## 目标

- 只被一个应用使用的模块、组件、素材回到该应用。
- 被两个及以上应用或共享壳使用的能力进入现有公共包。
- 主题单独成包 `@pro-react-admin/theme`。不接 `app-shell` 的项目只依赖主题包。Storybook 和以后的轻量应用都能这样接。
- 文案单独成包 `@pro-react-admin/i18n`。不接 `app-shell` 的项目只依赖文案包。Storybook 和以后的轻量应用都能这样接。
- 应用壳 Store、登录页和跨应用壳组件进入 `@pro-react-admin/app-shell`。
- 浏览器侧认证、数据、请求、导航、KeepAlive、PWA、Tracking 按 `auth` / `data` / `platform` / `app-shell` 边界入包。
- 删除 `src/index.tsx` 占位入口；各应用 HTML 直接指向自己的入口。
- 删除已空的 `src/routers`、`src/config`、`src/lib` 以及 showcase 中搬迁后留下的空目录。
- 项目注册表从 `src/projects/registry.json` 迁到 `config/`。
- 登录、权限、审计、API 契约、Remote 名称、端口和环境变量保持不变。
- 不保留根 `src/` 兼容转发。

## 非目标

- 不改租户登录方式、权限模型、审计事务或 HTTP 路径。
- 不把 `@w.ui/wui-react` 改名，不扩大其已发布公开面。
- 不把 showcase 演示页、CRM、销售流程抽成公共业务包。
- 不在本轮拆分中英文文案文件到各应用。
- 不把 `server/enterprise` 收入 `apps/admin-api`。
- 不要求 starter 改用共享后台布局。
- starter 自行决定是否接入主题包和文案包。不接入时继续使用自己的明暗切换和英文文案；接入后即可使用共享主题和语言切换。本轮不替 starter 做接入。

## 约束

- 共享包不能导入 `apps/`，也不能在收口完成后继续导入根 `src/`。
- 应用之间不能互相导入实现文件。
- `packages/auth`、`packages/data`、`packages/platform` 的默认导出继续保持无 React 页面、可供 starter 直接使用。
- 浏览器实现只能通过这些包的 `./browser` 子路径，或通过 `@pro-react-admin/app-shell`、`@pro-react-admin/theme`、`@pro-react-admin/i18n` 暴露。
- 目录迁移期间不改鉴权、审计和 API 行为。
- 用户未要求提交时，不创建 git commit。

## 方案选择

采用做法三：按现有包边界分步收口，不留转发。主题和文案从壳中拆出，各自单独成包。

未采用整目录搬进新建 `packages/runtime`，因为那会把登录、主题、埋点和工具函数重新揉成大包。也未采用根 `src/` re-export 兼容层，因为上一轮已明确不要兼容转发。也未把主题或文案继续放进 `app-shell`，因为不接壳的项目仍需要主题设置和中英文运行时。

## 目标归属

### 回迁到应用

| 现在 | 去向 | 原因 |
| --- | --- | --- |
| `src/app/modules/default.ts` 及其测试 | `apps/showcase/src/app/modules/` | 只装配 showcase 的通知、页面模板、CRM |
| `DeploymentFlow`、`AnimInViewBasic`、`NumberFlowFix`、`DottedStepper`、`SectionNotFound`、`AppEChartsCommon` | `apps/showcase/src/components/` | 当前只有 showcase 页面或路由使用 |
| `LandingPage`、`CustomSwitch`、`DescBox` | `apps/showcase/src/components/` | 无应用运行时引用，只剩 Story；作为展示残留回 showcase |
| `AuthenticatorPage` | `apps/admin` | 只有 admin 的组织管理路由使用 |
| `AuthCallback`、`PermissionGuard` | `apps/showcase` | 当前只有 showcase 路由或通知模块使用 |
| showcase 专用素材：cinema、reading、audio、video、演示图片 | `apps/showcase/src/assets/` | admin 不引用这些素材 |
| `src/assets-optimized` 及对应构建脚本输出 | 跟随 showcase 媒体素材 | 这是 showcase 音视频的构建预处理产物 |
| `src/shared/styles/pageContent.module.less` | `apps/showcase/src/` | 只有 showcase 页面使用 |
| showcase 专用工具：`aidFn`、`confetti`、`svgExport`、`previewScale` | `apps/showcase/src/` | 只有 showcase 页面使用 |
| showcase 专用 hooks：`useRect`、`useWebsocket`、`useCycle`、`useRootClick` | 随调用方进入 showcase 或对应组件目录 | 当前没有第二个应用引用 |
| 当前无运行时引用的其余 `@hooks`、`tryCatch`、`waitTime`、`suffix` | `apps/showcase/src/` | 本轮不删现有源码；它们原本属于默认展示站工具清单 |

`src/app/modules/feature-manifests.test.tsx` 同时引用 admin 与 showcase 清单。拆成各应用自己的清单测试，不得让一个应用导入另一个应用，也不得让 showcase 继续从根 `src/` 装配模块。

### 进入公共包

| 现在 | 去向 | 原因 |
| --- | --- | --- |
| `src/theme/`、主题 token、`theme-tokens.generated.css`、`fonts.css`、`reset.css` | `packages/theme` | Storybook 和不接壳的项目也要能单独使用主题 |
| `src/theme.tsx`、`action-links.css`、`ThemeFeedback` | `packages/app-shell` | 前者负责创建路由并挂上壳布局；后者把 Ant Design 提示接到宿主反馈 |
| `src/i18n/`、接到 i18n 的 `LanguageSwitcher` | `packages/i18n` | Storybook 和不接壳的项目也要能单独使用中英文运行时并切换语言 |
| `src/app/model/` | `packages/app-shell` | 每个应用根一份壳 Store，布局和启动都依赖它 |
| `src/platform/auth/pages/signin`、`AuthShowcase`、`EnterpriseSignIn` | `packages/app-shell` | admin 与 showcase 共用登录页，且依赖 wui 与主题 |
| `ProtectedRoute`、`AuthButton` | `packages/app-shell` | 路由守卫被 admin 与 showcase 共用；`AuthButton` 依赖同一套权限展示 |
| `NoMatch`、`SettingDrawer`、`ScrollToTop` 路由适配、`SafeLink` | `packages/app-shell` | 共享壳或多个应用使用，或属于带权限的导航适配 |
| `useRemoveGlobalLoader` | `packages/app-shell` | 主题启动时使用 |
| `src/platform/errors`、`feedback`、`keep-alive`、`pwa`、`tracking`、`telemetry`、`config` | `packages/app-shell` | React 宿主运行时，由启动壳装配 |
| `src/platform/api` | `packages/data` 的 `./browser` | 浏览器请求客户端，供数据和认证会话使用 |
| `src/platform/auth` 中会话、权限服务、路由策略、hooks、企业/演示 API | `packages/auth` 的 `./browser` | 浏览器认证运行时；默认同构内核保持不变 |
| `src/platform/data/resourceEvents.ts` | `packages/data` 的 `./browser` | 资源失效订阅属于数据客户端 |
| `src/platform/navigation`、`modules`、`mfe` 的 React 包装 | `packages/app-shell` | 算法已在 `packages/platform`；React 装配属于宿主 |
| `src/shared/lib/password.ts` | `packages/auth` 的 `./browser` | 演示登录的密码生成与校验属于认证运行时 |
| `src/shared/lib/publicFn` | `packages/app-shell` | 登录页、注册页和壳层页头共用本地存储与格式化 |
| 壳层共用素材：logo、明暗图标 | `packages/app-shell` | `AdminLayout` 页头、showcase 首页和权限预览共用 |
| `src/sw.ts` | `build/sw.ts` | 构建期 PWA worker，不属于某个应用页面 |
| `src/projects/registry.json` | `config/project-registry.json` | 构建注册表，不是应用源码 |

`@pro-react-admin/theme` 提供 `ProThemeProvider`、主题 token、Ant Design 主题生成和 CSS 变量。它不导入 `app-shell`，也不依赖壳 Store。调用方传入 `projectId` 即可读写主题偏好。`ThemeSettings` 里现有的布局字段继续保留，避免改掉已保存的主题偏好结构。`LayoutMode` 类型随主题包提供，壳布局从主题包读取该类型。

`@pro-react-admin/i18n` 提供现有 i18n 实例、中英文文案，以及接到 i18n 的语言切换控件。它不导入 `app-shell`。切换控件的外观继续使用 `@w.ui/wui-react` 的 `LanguageSwitcher`。壳层页头从文案包引用同一个控件。本轮不把文案文件拆到各应用。`scripts/validate-i18n.mjs` 改为读取文案包中的 locale 文件。

`packages/platform` 继续只提供路由归一、模块注册表、MFE 桥和版本范围。`src/platform` 里对它的再导出在调用方改为直接引用包之后删除。

`packages/data` 已提供 Provider、REST、内存适配和缓存。`src/platform/data` 的再导出删除，应用改为从 `@pro-react-admin/data` 引用。

请求客户端进入 `packages/data` 的 `./browser` 后，继续只依赖 `contracts`。当前 `request.js` / `http.js` 读取的会话、租户头、登录失效处理、错误提示和日志，改为由 `app-shell` 在启动时注入。`auth` 与 `data` 不互相导入。登录失效跳转、错误提示和请求头行为保持与现在一致。`http.js` 里的 React hooks 可以留在 `./browser`，默认导出仍保持无 React 页面。

### 删除

- `src/index.tsx`
- 空目录：`src/routers`、`src/config`、`src/lib`、`src/components/hooks/useOAuth`
- showcase 空目录：`features/administration`、`pages/terms`、`pages/privacy` 等搬迁残留
- 收口完成后整个根 `src/`。若某步结束时仍有未迁文件，必须在设计验收前迁完，不能留转发文件。

## 入口与别名

各应用 `index.html` 的脚本改为指向自己的入口，例如 admin 使用 `./src/index.tsx`。Vite 开发服务器按当前项目解析该入口。`scripts/vite-entry.test.mjs` 改为断言真实入口，不再依赖 `../../src/index.tsx` 占位替换。

`config/path-aliases.json` 在迁移期可以把旧别名暂时指向新包源码，便于分步替换导入。每一步结束时，被迁走的目录不得再留在 `src/`。最后一步删除不再需要的根别名，例如 `@stateless`、`@platform`、`@theme`、`@app/model`。应用和 `app-shell` 改为从包名导入。

Storybook 改为扫描 `packages/theme`、`packages/i18n`、`packages/app-shell`、`packages/wui-react`、`packages/business-ui` 以及各应用自己声明的 stories，不再扫描根 `src/`。Storybook 预览只接入主题包和文案包，不接入后台布局。静态素材目录改为公共壳素材加 showcase 素材。

## 依赖方向

```text
apps/*  →  app-shell / theme / i18n / business-ui / wui-react / auth / data / platform / contracts
app-shell  →  theme / i18n / business-ui / wui-react / auth / data / platform / contracts
theme  →  React / Ant Design
i18n  →  i18next / react-i18next / wui-react
auth、data、platform  →  contracts
packages/*  ↛  apps/*
packages/*  ↛  根 src/
apps/*  ↛  其他 apps/*
theme  ↛  app-shell
i18n  ↛  app-shell
```

`app-shell` 的导入边界从“只禁止 `apps/`”收紧为同时禁止根 `src/` 和其他应用。

## 实施顺序

这是一个项目，按可验收切片推进。每一步都要能启动相关应用。

1. 回迁应用残留，删除空目录和 `src/index.tsx`，各应用 HTML 改指向自己的入口，注册表迁到 `config/`。
2. 把主题收入 `@pro-react-admin/theme`，把文案收入 `@pro-react-admin/i18n`；把壳 Store、登录页和跨应用壳组件收入 `app-shell`。应用与 Storybook 改为从对应包引用。
3. 把浏览器 auth / data / api 收入对应包的 `./browser`，把其余 React 宿主能力收入 `app-shell`，删除 `src/platform` 再导出。
4. 清理剩余 hooks、shared、assets、sw，收紧导入边界，删除根 `src/`。

## 验收

- `pnpm --filter @pro-react-admin/admin dev`、`showcase`、`shell`、`project-a`、`project-b`、`docs storybook`、`admin-api` 仍能按现有方式启动。
- admin 仍提供组织管理、用户协议和隐私政策；showcase 仍不提供这三块。
- project-a 单独打开仍是自己的 Remote 页面。
- 各应用 HTML 不再引用 `src/index.tsx`。
- 仓库中不存在根 `src/` 兼容转发。
- `packages/auth`、`packages/data`、`packages/platform` 默认导出仍可被 starter 使用。
- Storybook 和不接 `app-shell` 的项目可以只依赖 `@pro-react-admin/theme` 使用主题，只依赖 `@pro-react-admin/i18n` 使用文案并切换语言。
- starter 不接主题包和文案包时，现有明暗切换和英文界面保持可用。
- 现有登录、权限、审计和 API 行为与迁移前一致。
- `pnpm run check:import-boundaries`、`typecheck` 和相关单测通过。

## 已确认的产品决定

- 各应用自己的残留搬回对应应用。
- 公共内核开始按现有包边界收入 `packages/`。
- 空目录和占位入口删除。
- 按做法三推进：分步收口，不留转发。
- 主题单独成包。不接 `app-shell` 的项目只依赖主题包。Storybook 和以后的轻量应用都能这样接。
- 文案单独成包。不接 `app-shell` 的项目只依赖文案包。Storybook 和以后的轻量应用都能这样接。
- 接到 i18n 的语言切换控件放进文案包。
- starter 自行决定是否接入主题包和文案包。本轮 starter 先保持不接入。

## 实现侧决定

以下由实现侧按现有约束拍板，产品行为保持不变：

- 浏览器子路径的具体文件划分，只要默认导出仍保持无 React 页面。
- 迁移期旧别名指向新包源码的保留时长，只要每一步都不在 `src/` 留转发文件。
- `feature-manifests` 测试拆到各应用。
- 无运行时引用、仅剩 Story 的展示组件，放入 showcase 后继续出现在 Storybook。
- 请求客户端通过启动注入拿到会话、租户头、失败处理和提示，不让 `data` 依赖 `auth` 或 `app-shell`。
- 认证 React 页面和守卫按调用方拆分：两边共用的进 `app-shell`，只被一个应用使用的回该应用。
- 本轮不删除仍有源码的未引用模块；无主展示工具回 showcase。
- `password` 进 `auth` 的 `./browser`，`publicFn` 进 `app-shell`。
- 主题包名定为 `@pro-react-admin/theme`，目录为 `packages/theme`。
- 主题包不依赖壳 Store；调用方传入 `projectId`。
- `src/theme.tsx` 这种带路由装配的入口留在 `app-shell`，主题包只提供主题运行时。
- 文案包名定为 `@pro-react-admin/i18n`，目录为 `packages/i18n`。
- 语言切换控件的外观继续使用 `wui-react`，文案包只负责接到 i18n。
- `SettingDrawer` 留在 `app-shell`，因为它同时改壳布局；不接壳的项目通过主题包的 `ProThemeProvider` 改主题设置。
- 本轮不改 starter 的主题实现和英文文案。
