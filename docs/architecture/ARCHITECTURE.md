# 技术架构

本文记录当前仓库的实现与运行结构。整体目标、目标目录和渐进迁移顺序以[目标架构](./TARGET_ARCHITECTURE.md)为准。两份文档分别描述现状和目标，目录尚未迁移到目标位置时不会把目标结构表述为现有实现。

## 产品与应用边界

Pro React Admin 是 React 管理应用工作区，包含组件展示应用、精简企业入口、多个独立项目、Module Federation Host/Remote 和独立 UI 包。它采用 React 19、Ant Design 6、React Router 7 Hash Router、Zustand 5、Webpack 5、TypeScript 6。声明版本见[自动生成参考](../reference/PROJECT_REFERENCE.md)，安装版本以 lockfile 为准。

`showcase` 保留展示功能、通知和内存 CRM/页面模板；`admin` 在真实 API 模式下注册组织管理、审批、审计、登录验证器、持久化销售模块、通知中心和技术底座助手。设置 `REACT_APP_USE_MOCK=true` 时，企业构建只保留组织管理演示。两者入口、路由和产物独立。企业后端支持单实例 SQLite 自托管及独立 Vercel API + Neon PostgreSQL，真实模式为租户账号、RBAC、TOTP、客户/跟进/商机、会话撤销和事务审计提供持久化。

```mermaid
flowchart TD
  Registry[项目注册表] --> Build[统一项目解析与 CLI]
  Build --> Roots[default / enterprise / projects / shell]
  Roots --> App[app 装配 / 路由 / 布局 / Store Provider]
  App --> Features[features 业务模块]
  Features --> Platform[platform 请求 / 授权 / DataProvider / MFE]
  Features --> Shared[shared 通用能力]
  App --> Package[packages/wui-react]
  Policy[路由与菜单策略] --> App
  Policy --> Platform
  Platform --> Service[可替换业务服务]
  Service --> HTTP[Express 企业 Router]
  HTTP --> Domain[strict 业务授权与会话]
  Domain --> SQLite[SQLite 单实例 / 持久卷]
  Domain --> Postgres[PostgreSQL / 独立 Vercel API]
```

上图概括构建、代码依赖和服务层次。请求、身份切换、资源失效、Remote 加载及故障退化见[运行时链路与信任边界](./ARCHITECTURE_RUNTIME.md)；部署路径见[SQLite](../deployment/VERCEL_SQLITE.md#选择部署方式)和[Vercel + Neon PostgreSQL](../deployment/VERCEL_NEON_ENTERPRISE.md)。

## 代码组织

| 目录                   | 职责                                                     | 约束                                      |
| ---------------------- | -------------------------------------------------------- | ----------------------------------------- |
| packages/app-shell     | React root、统一 Application、RemoteScope、后台布局、登录页与宿主运行时 | 入口返回 root/store/unmount，支持明确销毁 |
| packages/theme         | 主题 Provider、token 与 Ant Design 主题                  | 不依赖 app-shell，调用方传入 projectId    |
| packages/i18n          | 中英文运行时、文案与语言切换控件                         | 不依赖 app-shell                          |
| packages/auth          | 同构 RBAC；浏览器会话与权限走 `./browser`                | 默认导出无 React 页面                     |
| packages/data          | DataProvider 与缓存；浏览器请求客户端走 `./browser`      | 默认导出无 React 页面                     |
| packages/platform      | 无 React 的路由归一、模块注册表与 MFE 桥                 | 不导入 app、features、pages               |
| apps/showcase/src/app/routing        | 展示应用路由模块、认证装配                               | 通用路由算法在 packages/platform          |
| packages/app-shell/src/model | 应用壳 Store 工厂与 Provider                       | 每个根实例独立，持久化按 projectId 命名   |
| apps/admin/src/features | 组织管理与销售 feature                                  | 页面通过领域 API 或 DataProvider 访问数据 |
| apps/admin/src         | Enterprise 应用组合、后台路由、协议与隐私页              | 通过 app-shell 与公共包接入共享能力       |
| config/project-registry.json | 项目注册表                                         | 复用装配与平台，不复制基础算法            |
| apps/showcase/src      | 默认展示入口、展示路由、展示页和演示模块                 | 复用共享壳层、布局和公共包                |
| apps/shell / project-a / project-b | 微前端 Host 与 Remote                          | 保持 Remote 名称、端口和生产路径          |
| packages/wui-react     | 可发布 UI 组件                                           | 自包含，禁止导入应用源码                  |
| server/src/enterprise      | SQLite / PostgreSQL 业务服务与存储、显式租户初始化       | 业务核心 strict；授权和审计在服务端执行。账号生命周期、审计证据和客户关系操作分别落在 `control-ops` 与 `directory-ops`，SQLite 同步写路径保持事务内同步 |
| apps/admin-api-vercel    | 独立 Vercel PostgreSQL API 入口                          | 不复用 SQLite 运行时                      |
| packages/app-shell/src/components | 跨应用壳组件                                   | 新业务优先进入对应应用的 features         |

`config/path-aliases.json` 派生 TS/Jest/Webpack 别名。`@routers` 是构建时项目路由别名；`@app/routing` 明确指共享装配与展示路由，不等于当前项目。导入方向由 `check:import-boundaries` 强制检查。

Enterprise 的应用组合、销售和组织管理已迁至 `apps/admin/src`。展示应用已迁至 `apps/showcase/src`，微前端示例已迁至 `apps/shell`、`apps/project-a` 和 `apps/project-b`。启动壳和后台布局在 `packages/app-shell`。浏览器认证和请求分别在 `packages/auth` 与 `packages/data` 的 `./browser`。仓库根目录不再放置共享源码目录。

## 路由、菜单与授权

`config/route-policy.json` 是权限、标题、翻译、菜单父级、排序和图标名的维护入口。页面结构仍由路由模块表达。导航树统一供侧栏和全局搜索使用，并同时过滤未注册页面和未授权页面；空分组不展示。面包屑从 React Router 实际匹配生成，参数页使用实际地址。`normalizeRouteTree` 统一 index/相对路径/绝对路径和 Tab metadata，projectB 不再复制算法。

`PermissionService` 维护身份绑定的缓存和订阅快照，`useSyncExternalStore` 让路由、菜单、按钮和角色守卫同时响应刷新、失败撤权、同页退出和跨标签页身份变更。订阅期间缓存到期会重新同步，回到窗口也检查失效缓存。旧请求由 generation 与当前凭据双重检查丢弃。策略优先于宽泛 routes grant，未知路径须显式授权。详见[授权](./USER_ROLE_PERMISSION.md)。

## 状态与生命周期

`createAppStore`/`AppStoreProvider` 为每个应用根创建 Zustand store，只持久化侧栏偏好，键为 `pro-react-admin:<projectId>:shell`；主题使用独立 `:theme` 键。业务数据、登录身份、ReactNode 和断点不持久化到壳 Store。同一个 projectId 的不同根仍隔离内存；后续根可以恢复同项目偏好。

`KeepAliveProvider` 管理本根的缓存、LRU 和定时器，默认保留最多 5 个非持久页面，首页独立保留。退出 Provider 取消定时器；Remote 的相同 pathname 不会互相驱逐。Tabs 刷新使用 generation 实际重挂载当前页面，保留其它页草稿。缓存限额以内保留草稿，超过限额会丢弃最旧页；这不是永久草稿存储。

`SessionScope` 在凭据或租户变化时销毁页面树、Tabs、KeepAlive 与业务 Provider，避免旧身份的数据与表单进入新工作区。企业权限缓存绑定 tenant 与 user ID，资源缓存实例绑定当前会话。当前 origin 仍只有一个活动身份，跨标签页共享并同步切换；不支持多个并行身份。Module Federation 不提供权限或样式沙箱；即使 Remote 脚本来自另一域名，仍在 Host 页面上下文执行。不可信子应用须使用独立 origin 的 iframe 等隔离边界。

## 数据与功能

`platform/modules` 只接受编译期模块契约 v2，旧 v1 和未知版本在装配前被拒绝。模块声明 routes、resources、Provider、dependencies、capability、宿主版本范围、数据迁移边界、卸载策略和 Header 插槽。showcase 选择通知、CRM 演示与业务页面模板；admin 真实 API 模式选择组织管理、持久化销售模块、通知中心和技术底座助手，Mock 模式只装配组织管理。注册表检查能力声明与编译功能一致、版本兼容、依赖环、重复路由和精确权限策略，Provider 随应用根创建与销毁；通知 Store 已消除全局单例。公共 Header 通过模块插槽装配通知，详见[模块指南](./MODULES.md)。

`platform/data/provider.ts` 定义分页、查询、取消、CRUD 和资源解析契约；REST adapter 复用已有请求层和会话处理，响应经领域 parser 验证。`features/administration` 提供用户、角色、部门、邀请、审批和审计管理；真实模式的审计页还提供完整性校验、归档副本和 Webhook 配置。demo Provider 在应用实例中维护数据并检查角色引用，REST Provider 对接真实接口；详见[企业资源接入](../operations/ENTERPRISE.md)。`features/pagePatterns` 用单个内存 Provider 贯穿查询表格、基础/分步表单、详情及结果，仅由 showcase 装配，接入步骤见[业务页面模板](../development/PAGE_PATTERNS.md)。

`platform/data/cache.ts` 在 Provider 上装饰服务端数据缓存：按会话创建实例，资源/记录/规范查询组成键，15 秒 TTL、最多 100 项、同键请求共享、每消费者独立取消。成功写入通知相关资源重新加载，用户/角色写入失效审计，角色写入同时失效用户和角色选项；失败不缓存。失效或身份变化后，在途旧结果不能重新填充缓存。管理 Provider 另订阅经授权的资源失效 WebSocket；后台刷新、乐观更新和分布式缓存仍未接入，其它 feature 暂未统一迁移。

独立的 `useWebsocket` hook 提供通用客户端连接能力；企业资源事件通道使用 `platform/data/resourceEvents.ts` 与认证的服务端契约。开发代理同时转发票据 HTTP 请求与 WS upgrade。MFE `mfe:*` 桥仍是 Host/Remote 浏览器内事件与受限 `postMessage` 契约，不能替代服务端 WS 通道。SQLite API 的 WS 使用单实例进程内有界事件日志；PostgreSQL API 使用数据库 `LISTEN/NOTIFY` 跨 Function 实例通知，连接故障时按审计游标轮询，详见[Vercel + Neon](../deployment/VERCEL_NEON_ENTERPRISE.md#已实现的范围)。

本地 SQLite 后端使用 Node 22.22.2+ 原生 TypeScript/SQLite；独立 Vercel API 使用 PostgreSQL `pg` 连接池及显式迁移。HTTP、业务授权、存储分别组织；列表、记录及写入按服务端会话的租户过滤，客户端 header 不能选择另一个租户。业务写入与审计在数据库事务中提交；两种数据库均不能把数据库管理员视为不可绕过的外部审计边界。配置与恢复步骤分别见[企业资源](../operations/ENTERPRISE.md)和[Vercel + Neon](../deployment/VERCEL_NEON_ENTERPRISE.md)。

## 构建、部署与性能

`config/project-registry.mjs` 为 Webpack、项目命令、预览、清理、脚手架和部署组合提供同一项目解析；拒绝越界和重叠产物目录。脚手架同步 Remote import/type、部署 headers 和项目参考。生产缓存按项目/MFE 角色/环境隔离。

Sentry 在启用时动态加载；设置抽屉、鼠标效果、轨迹按需加载，装饰动画默认关闭。企业路由树不引用展示路由清单，避免把图表/媒体/编辑器编译为业务页面。实际收益由[构建统计](../development/BUILD.md)和浏览器测试确认。

部署使用现成产物组合，支持 Vercel、GitHub Pages 和 Nginx 静态镜像；HTML/Remote entry/manifest 及时刷新，内容 hash 资源长期缓存。CI 分别验证展示、企业、微前端、Storybook、组件库，上传可复用产物。修改流水线不代表已部署。

## 当前能力与边界

以下是仓库当前实现，不代表已部署环境完成验收。测试入口与报告见[质量门禁](../development/QUALITY.md)，上线前输入见[恢复 runbook](../runbooks/ENTERPRISE_RECOVERY.md)。

| 领域       | 当前实现                                                                                                                                                                     | 尚未覆盖的边界                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 身份与数据 | 身份和组织成员分离，支持活动组织切换；浏览器会话使用 HttpOnly Cookie 与 CSRF；SQLite schema v14 有离线迁移、校验备份、恢复及旧 schema 回滚演练；PostgreSQL schema v11 有独立的版本化迁移与 API | 旧 fixture 不代表真实部署库；OIDC 适配器默认关闭，生产 SSO 仍待 ADR 签字；没有获批的 RPO/RTO    |
| 资源更新   | SQLite API 写入后发布租户和权限过滤的资源失效事件；PostgreSQL API 使用 `LISTEN/NOTIFY` 与审计游标轮询回退；客户端清理缓存                                                    | SQLite 事件日志只在单实例进程内；没有记录内容订阅、后台刷新或乐观更新            |
| 模块扩展   | 静态 manifest v2 声明能力、宿主版本范围、依赖、迁移边界和卸载策略；旧 v1 直接拒绝                                                                                            | 清单只声明迁移要求，不执行迁移；没有运行期加载、来源信任或插件沙箱               |
| 类型与体验 | 全局 TypeScript strict 已开启，新业务核心、平台/共享层、Tabs 和 Sider 有独立 strict 门禁；en/zh 资源与 JSX 文案回归门禁已加入 `ci:quality`；Web Vitals 采集及 p75 汇总已实现 | 部分历史展示页与遗留 JS 的严格类型和本地化尚未完成，真实设备性能基线仍待部署流量 |

边界按性质分级如下：

- **上线前置（P0）**：真实旧库副本与目标持久卷上的升级、备份、恢复及兼容旧 artifact 的回滚演练尚未完成，RPO/RTO、备份位置、写入冻结/重放方案待部署 owner 确认。SQLite 事件日志仅限单 API 进程，PostgreSQL 通知与轮询回退仍需目标环境验收。浏览器企业会话已改为 HttpOnly Cookie 与 CSRF；生产跨站部署必须使用精确 CORS origin 与 `SameSite=None; Secure`。
- **身份运营（P1，生产 SSO 待决策）**：本地邀请、离职交接、自助改密、空闲锁屏和 TOTP 人工恢复已接入。部门支持上下级，成员归属一个部门。SCIM 默认关闭，提供部分用户和部门同步，不按邮箱合并；创建用户的角色选择及其限制见[企业资源](../operations/ENTERPRISE.md)。OIDC 适配器已实现且默认关闭；生产 SSO 仍以本地账号、租户成员、RBAC 与 TOTP 为准。[OIDC ADR](../decisions/ADR-001-oidc-identity-and-tenant-roles.md) 的 issuer、客户端注册、绑定责任、角色来源与恢复责任待签；签字前生产 SSO 保持关闭，不按邮箱自动合并，也不从 IdP claims 创建关联、成员或角色。SAML 仅在有明确客户需求时再做。
- **客户数据授权（P1）**：客户关系、合并及导出应用客户行范围；合并会检查受影响的关系和商机。客户搜索不会匹配当前成员无权查看的邮箱与电话。部署前仍需结合实际角色配置和业务数据验证，详见[销售模块](../development/SALES.md#客户关系和导入导出)。
- **按需增强（P2）**：记录级订阅、后台刷新、乐观更新与分布式缓存尚未接入。先取得单实例 SQLite 与 PostgreSQL Function 路径的负载、断线、恢复证据，再决定持久 outbox、跨实例顺序保证及前端刷新策略；不把进程内 WebSocket 当作多实例一致性保证。
- **当前非目标**：运行期插件/动态模块加载与沙箱、SSR/路由 loader、服务拆分。静态模块契约 v2 只覆盖编译期装配；确有第三方模块或独立部署需求时，再另行设计来源验证、隔离（如独立 origin iframe）、版本协商与发布兼容矩阵。
- **持续项**：按领域迁移遗留 JS 与展示页面，扩大 strict 与 i18n 覆盖；i18n scanner v2 保留历史展示页基线，AST 扫描不能替代运行时文案检查；本地 Web Vitals 汇总不能推定真实设备阈值。

## 后续推进

按依赖顺序推进；未完成前，不以测试通过替代目标环境验收：

1. **生产数据门禁（P0）**：在真实旧库副本与目标卷复演升级、备份、恢复及兼容旧 artifact 的回滚；由部署 owner 确认 RPO/RTO、备份位置和写入冻结/重放方案。`db-admin drill` 仅覆盖单机 SQLite 恢复与校验，不代替主机和网络恢复。
2. **身份运营（P1）**：本地账号运营能力（邀请、停用、恢复、最后凭据保护）已落地。下一步先签 [OIDC ADR](../decisions/ADR-001-oidc-identity-and-tenant-roles.md) 的外部决策项，再打开生产 OIDC/关联/解绑；验收覆盖跨组织撤权、解绑、账号恢复、并行会话、IdP 停用、密钥轮换、邮箱碰撞不合并与完整审计。
3. **API 收敛（P1，可与 1、2 并行）**：按[API 目标架构](./TARGET_API.md)将 `apps/admin-api`、`api/`、`server/src/enterprise` 与 `apps/admin-api-vercel` 收敛为模块化单体；先建立 API 依赖检查与双库契约测试，以销售客户/商机为试点，按领域迁移后统一宿主与旧包。契约测试使用真实测试数据库驱动，保持现有 URL、错误码、CORS、限流及 WS/SSE 行为不变。
4. **规模与实时性（P2）**：分别取得 SQLite 单实例与 PostgreSQL Function 路径的负载、断线与恢复证据，再决定持久 outbox、跨实例顺序保证、后台刷新与乐观更新。SQLite 进程内 WS 不能作为多实例一致性保证，PostgreSQL 通知与轮询也须经目标环境验收。
5. **模块扩展（按需）**：仅在出现第三方模块或独立部署需求时设计运行期插件的来源验证、隔离、服务端扩展、版本协商与发布兼容矩阵，不扩展静态 v2 清单的适用边界。
6. **工程与目录收敛（持续）**：按领域迁移遗留 JS 与展示页面，逐步扩大根 strict 与 i18n 覆盖；验证同一 artifact 的 API/Remote 环境切换与密钥边界；长期将 `config/`、`scripts/`、`build/` 收敛到 `tooling/`，并按[目标架构](./TARGET_ARCHITECTURE.md)收敛 `apps/admin`、`apps/showcase`、`apps/storybook` 组合根。
