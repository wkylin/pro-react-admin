# Module Federation 开发与部署

按终端划分的启动命令、访问地址和独立 Remote 预览见[快速上手](../development/GETTING_STARTED.md#微前端)。

在线演示入口：[Shell 门户](https://wkylin.github.io/pro-react-admin/mfe/#/portal)、[Shell 内的研发需求](https://wkylin.github.io/pro-react-admin/mfe/#/projectA/requirements)、[Shell 内的测试质量](https://wkylin.github.io/pro-react-admin/mfe/#/projectB/tasks)、[独立 Project A](https://wkylin.github.io/pro-react-admin/projects/projectA/#/projectA/requirements)、[独立 Project B](https://wkylin.github.io/pro-react-admin/projects/projectB/#/projectB/tasks)。Pages 使用浏览器演示数据，不提供持久化企业 API；完整入口与数据边界见[在线体验](../../README.md#在线体验)。

Vercel 独立站点入口：[Shell](https://pro-react-admin-shell.vercel.app/#/portal)、[Project A](https://pro-react-admin-projecta.vercel.app/#/projectA/requirements)、[Project B](https://pro-react-admin-projectb.vercel.app/#/projectB/tasks)。Shell 加载的是远端 A/B 组件；直接访问 A/B 则各自独立运行。数据模式由对应站点的构建及 API 配置决定。

## 开发

分别启动三个终端：

```bash
pnpm --filter @pro-react-admin/shell dev
pnpm exec cross-env MFE_ROLE=remote pnpm --filter @pro-react-admin/project-a dev
pnpm exec cross-env MFE_ROLE=remote pnpm --filter @pro-react-admin/project-b dev
```

Shell 默认 8080，被占用时自动改用后续空闲端口，并跳过 Remote 的 8081/8082。Remote 仍使用 8081/8082。Shell 可独立启动，`/#/portal`、`/#/architecture` 和 `/#/communications` 是 Shell 自有页面；`/#/projectA/*` 与 `/#/projectB/*` 按需加载对应 Remote。Shell 的公共导航在自有页面、Remote 页面及加载失败时保留，子应用渲染在内容区。Remote 不可用时仍可切换到 Shell 门户或其他应用，失败的 Remote 提供整页刷新重试。

Project A 是需求中心，Shell 中的页面包括 `/#/projectA/requirements`、`/#/projectA/requirements/new` 和 `/#/projectA/requirements/:id`；Project B 是测试质量中心，提供 `/#/projectB/tasks`、`/#/projectB/tasks/new` 和 `/#/projectB/tasks/:id`。各自 Remote 在 Shell 的同一个 Router 中匹配子路由。A 的“提交测试”通过通信桥通知 Shell 导航到 B；B 完成测试后发送结果事件。事件只携带协议版本、事件与业务 ID、发送方和时间，业务内容重新从数据源读取；Shell 的通信记录是本页内存，不是持久消息队列。

独立访问 A、B 时，在另外的终端分别运行以下命令（不要设置 `MFE_ROLE=remote`）：

```bash
pnpm --filter @pro-react-admin/project-a dev
pnpm --filter @pro-react-admin/project-b dev
```

按终端实际打印的地址访问，独立项目各自创建 Router 和 Store；端口可能因占用而变化。A 与 B 独立运行时也可以完成自己的页面操作，但独立窗口不会自动拥有 Shell 的跨应用事件桥监听。演示数据按浏览器 origin 保存；不同端口、不同域名下的独立页面不会共享这份数据。

## 数据模式与身份

三个应用构建时应使用一致的 `REACT_APP_USE_MOCK` 设置：`true` 使用浏览器演示数据；`false` 使用企业 API 的 `/api/admin/mfe-workflow/requirements` 和 `/api/admin/mfe-workflow/test-tasks`。Shell 的架构说明可以公开访问；真实数据页面需要有效企业会话，登录入口为各应用的 `/#/signin`。企业 API 按会话租户及 `mfe-requirement:*`、`mfe-test:*` 权限校验，列表最多返回 500 条。审批、权限和字段以服务端结果为准。

本地真实模式需同时启动企业 API 和三个前端，例如在各前端命令前设置 `REACT_APP_USE_MOCK=false`。Vite 开发服务的 `/api` 子路径代理到本地企业 API；实际 API 地址和端口以启动器输出与配置为准。首次使用已有数据库前，SQLite 必须迁移到 v15，PostgreSQL 迁移到 v12；先备份并按[企业资源](../operations/ENTERPRISE.md#sqlite-迁移备份与恢复)或 [Neon 部署指南](./VERCEL_NEON_ENTERPRISE.md)执行离线迁移。演示数据不是企业数据库内容，真实模式不会自动导入演示记录。

生产中建议为每个前端 origin 配置同源 `/api` 反向代理，并构建时将 `APP_BASE_URL` 设为空。这是部署方需要配置的方案，仓库不会自动为独立域名建立代理。Shell 加载 Remote 时，Remote 代码在 Shell 的 origin 下执行并使用 Shell 的会话；A/B 从自己的域名独立打开时，浏览器 Cookie 和 `localStorage` 不能假定跨 origin 共享，可能需要分别登录。若直接跨站调用 API，需正确设置精确 `CORS_ORIGINS`、HTTPS 与 Cookie 策略，并在目标浏览器验证第三方 Cookie 限制、CSRF、刷新及退出行为。三种前端的模式和 API 目标必须在构建时对齐；不要将登录凭据或数据库连接放入浏览器变量。

## 协议与失败处理

config/mfe-protocol.json 当前 protocolVersion 为 1，config/mfe-contract.mjs 定义 manifest 与共享依赖兼容策略，platform/mfe/bridge.ts 定义跨应用交互。生成项目契约由 sync:project-contracts 管理。

Host 加载前先 fetch 同目录 remote-manifest.json，校验 schemaVersion、name、protocolVersion 与完整 sharedDependencies。缺少共享依赖声明的旧式部分清单直接拒绝，不再猜测默认依赖；通过后才注入 remoteEntry.js。加载最多尝试 2 次，间隔 250 ms，总超时 15 秒；失败显示远程应用不可用的 fallback。共享 React 等依赖必须满足契约，manifest 检查不代替 Remote 来源信任。当前共享依赖使用 eager 模式；Remote 容器保留其同步初始化依赖，只有独立应用入口参与初始分块，remoteEntry.js 必须单独加载即可提供 get/init。独立应用不再导出相同全局变量，避免覆盖容器。

共享单例还包括 `i18next` 和 `react-i18next`，使 Remote 使用宿主的语言上下文；Shell 的语言切换会同步更新当前嵌入应用，A/B 单独运行时各自提供语言切换并初始化自己的语言上下文。浏览器保存的语言偏好受 origin 边界约束，不同独立域名不自动同步。部署升级时需协调更新 Shell 与两个 Remote：共享依赖清单须完全匹配，新旧版本混用会被完整性校验拒绝并显示 fallback。应使用版本化资源，待三者就绪后一起切换入口。

开发 URL 来自注册表，生产默认 /projectA/remoteEntry.js、/projectB/remoteEntry.js。MFE_PROJECTA_URL、MFE_PROJECTB_URL 可在构建侧覆盖，生产绝对地址需是无凭据的 HTTPS URL；生产默认同源相对路径由配置支持。配置变更需要重新构建 Shell，不是运行时应用市场。

## 分别构建和部署

三个应用可以分别构建部署。推荐 Shell 使用 `pnpm run build:mf:shell`，Project A、B 分别使用 `pnpm run build:mf:projectA:standalone` 和 `pnpm run build:mf:projectB:standalone`。Webpack 的 Standalone 构建同时保留独立页面与 Remote 容器，可将每个子项目作为一个产物部署，既直接访问网站，也供 Shell 加载。`vercel.projectA.json` 和 `vercel.projectB.json` 使用该构建方式。部署到子路径时按实际地址配置 `PUBLIC_URL`。如果改用 `build:mf:projectA` 或 `build:mf:projectB`，其默认资源路径面向聚合部署；不同构建会覆盖同一输出目录，发布前应核对实际产物和地址。

Shell 构建时通过 `MFE_PROJECTA_URL`、`MFE_PROJECTB_URL` 指向已部署的 Remote 入口；各 Remote 的 `remote-manifest.json`、`remoteEntry.js` 及其 chunks 必须同版本发布且可由 Shell 访问。生产 Remote 地址必须是 HTTPS 或支持的同源路径，目标环境须配置对应 CORS、CSP 和缓存策略。独立页面仍需分别配置 API 代理和登录。

上线前分别验证 Shell 单独运行、A/B 各自单独运行，以及 Shell 加载两个 Remote；检查深链接刷新、需求提交测试、测试结果回显、服务失联、身份失效和切租户。不同 origin 的演示数据不共享；真实跨 origin 协作依赖同一企业 API 及各 origin 的有效会话。

## 构建

```bash
pnpm run build:mf:vercel
pnpm run check:mfe-artifacts
pnpm run check:deployment-config
pnpm run build:mf:projectA:standalone
pnpm run build:mf:projectB:standalone
pnpm run test:e2e:mfe
```

浏览器测试在不同端口分别预览聚合 Shell、Project A 独立产物和 Project B 独立产物。须先构建聚合目录，再依次构建两个 Standalone：后者会覆盖 `dist-projectA` 和 `dist-projectB`，但不会改动已经组装好的 `dist-vercel`。

build-mfe.mjs 从注册表查找 mfeHost 和所有 remotes，直接调用已安装 Webpack，逐项构建并验证产物，再由 prepare-vercel-mfe.mjs 按 output/prodPath 组合 dist-vercel：根目录是 Shell，Remote 放在各自子目录。对应部署配置为 vercel.mfe.json；standalone Remote 构建使用独立命令并设根 PUBLIC_URL。

本地预览聚合产物，构建后执行：

```bash
pnpm exec serve -s dist-vercel -l 5080
```

访问 `http://localhost:5080/#/portal`。`build:mf:vercel` 不会自动部署；`PROJECT=shell pnpm run serve:dist` 只预览 `dist-shell`，无法同时提供组合目录里的两个 Remote。

跨域部署须配置 manifest 的 CORS、script 的可访问性与 CSP。remoteEntry/manifest 应及时验证，hash chunks 可长期缓存；旧资源需保留到在途页面退出。

浏览器回归测试验证 manifest 成功加载及服务失败后 2 次重试、fallback。构建 artifact 检查既验证 manifest，也在隔离 VM 中单独执行 remoteEntry.js，确认容器同步可用；浏览器回归验证真实 chunk 与共享模块加载。不能仅凭注册表宣称 Remote 已可运行。

## 根实例与通信边界

Standalone 通过 renderApp 创建独立 Store/KeepAlive Provider；导出的 Remote App 通过 RemoteScope 创建自己的上下文，复用 Host router，断点仅写本地 Store，不更改 Host document class。Shell、A、B 各自维护页面状态，不直接修改对方 Store；Host 卸载 Remote 时 React effects 清理订阅。需求提交与测试完成使用 `WorkflowEvent`，接收端校验协议、来源、业务 ID 和字段；通用 `mfe:state` 仍允许其它模块化状态。

`renderApp` 在应用根创建并管理 Router，其生命周期高于按身份重置的 `SessionScope`，卸载应用时释放。直接挂载公开的 `ProThemeIndex` 时，它会自行创建和释放 Router；如果外部应用将其放在会随身份改变而重挂载的作用域内，应使用导出的 `createAppRouter` 和 `AppRouterScope` 在该作用域外提供稳定实例，并在应用根卸载时调用 `router.dispose()`。Remote 继续复用 Host Router，不应自行创建。

`apps/showcase/src/hooks/useWebsocket` 是独立的通用浏览器 WebSocket hook，不属于 MFE bridge 协议，也不是企业资源事件客户端。企业管理 Provider 通过 `packages/data/src/browser/resourceEvents.ts` 订阅经票据认证的 `/api/events`，收到资源失效事件后清理对应缓存；其服务端协议和单实例限制见[企业资源](../operations/ENTERPRISE.md#资源-websocket-实时失效)。`mfe:*` 仍只表示 Host/Remote 浏览器内通信。

Bridge 是版本化的显式共享事件/状态，不是共用 UI Store。postMessage 验证版本、事件字段与精确 origin；不接受 wildcard origin。共享状态也不属于可信授权源。Module Federation 的 shared singleton 不等于状态、样式、身份或安全沙箱。

Fallback 保留整页刷新重试，因为失败的 Federation 外部 promise 可能被模块运行时缓存；仅重新创建 React.lazy 不保证恢复。刷新会重建运行时并重新校验 manifest。新 Remote 通过 project:create 生成并同步静态 import/type 和部署 headers；同步检查见质量门禁。
