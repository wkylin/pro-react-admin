# API 目标架构

本文定义 API 进入目标工作区后的职责划分和演进次序。它描述长期设计，不表示代码迁移或生产部署已经完成。整体目录和依赖关系见[目标工作区架构](./TARGET_ARCHITECTURE.md)。

## 设计目标

API 以一个模块化单体承载身份、组织管理、销售和其它服务端能力。模块按领域维护规则，部署入口负责组合环境和传输适配。SQLite 自托管与 PostgreSQL/Vercel 使用同一组领域用例和授权规则，通过存储适配器满足不同的事务、连接和事件需求。

同一 API 实现应能通过多个宿主运行。宿主可以是长期运行的 Node HTTP 服务，也可以是 Vercel Function。宿主差异集中在启动、连接生命周期、路由适配与部署设置中，不复制用户、角色、审批或销售规则。

```text
apps/admin-api/
├── src/
│   ├── bootstrap/
│   │   ├── self-hosted.ts          # 持久进程与 SQLite 组合
│   │   └── vercel.ts               # Function 与 PostgreSQL 组合
│   ├── transport/
│   │   ├── http/                   # Express 应用、错误和请求上下文
│   │   ├── websocket/              # 授权后的资源事件传输
│   │   └── vercel/                 # Function handler 适配
│   ├── modules/
│   │   ├── identity/               # 登录、会话、TOTP、租户身份
│   │   ├── administration/        # 用户、角色、访问申请、审计查询
│   │   ├── sales/                  # 客户、跟进、商机与阶段变更
│   │   ├── tracking/               # 独立授权和存储的遥测入口
│   │   ├── ai/                     # 服务端 AI 请求和用量限制
│   │   └── github-demo/             # 仅演示部署启用的 OAuth 示例
│   ├── adapters/
│   │   ├── sqlite/                  # 单实例、本地事务和迁移
│   │   ├── postgres/                # 连接池、并发事务和迁移
│   │   └── memory/                  # 仅用于隔离测试
│   └── platform/
│       ├── config/                  # 环境配置解析与 fail-fast 校验
│       ├── observability/           # 日志、请求 ID、健康检查
│       ├── security/                # 请求限流、来源策略和安全头
│       └── events/                  # 事件发布接口与游标
├── migrations/
│   ├── sqlite/
│   └── postgres/
└── test/
    ├── contract/                   # 两种数据库共用的契约测试
    └── integration/                # HTTP、迁移、并发与恢复测试
```

这是职责示意。实际目录可以随代码迁移调整，但领域规则、宿主、传输和持久化必须保持可区分。

## 模块接口与依赖

| 模块                  | 对外提供                                          | 依赖方向                     |
| --------------------- | ------------------------------------------------- | ---------------------------- |
| `contracts`           | 请求/响应模式、错误码、分页、事件和版本化共享类型 | 无业务实现依赖               |
| `modules/<domain>`    | 用例、领域校验、权限决策、Repository 接口         | contracts 与模块内部领域类型 |
| `adapters/<database>` | Repository 实现、事务、迁移和数据库专属查询       | 模块定义的接口与数据库驱动   |
| `transport/*`         | HTTP/Function/WebSocket 协议映射                  | 用例接口和 contracts         |
| `bootstrap/*`         | 配置、适配器、模块及传输的组合                    | API 内部所有可组合模块       |

依赖应从宿主与适配器指向领域用例所定义的接口。领域规则不读取环境变量，不导入 Express、Vercel SDK、SQLite 或 PostgreSQL 驱动。传输层不能自行推导角色或租户权限。存储适配器不能决定用户是否有权执行某个业务动作。

当前跨端权限模型由 `server/src/enterprise` 导入 `packages/auth` 的同构决策函数。后续应将服务端所需的权限值、主体信息与共享请求/响应模式继续收敛到 `packages/contracts`，或由 API 领域模块拥有服务端规则。浏览器认证界面和服务端授权实现不应通过共享客户端实现耦合。

## 领域模块边界

### 身份与租户

身份模块验证凭证、解析租户成员关系、管理会话和 TOTP。可信租户上下文来自经过认证的主体及服务端成员关系。请求头可以表达用户的目标组织，但必须通过主体的有效成员关系校验后才能形成当前租户上下文。

每个受保护用例接收不可变主体上下文。主体至少包含 principal、当前 tenant、成员状态和权限快照。客户端提交的角色、用户 ID、数据所有者或权限列表不能覆盖该上下文。

### 组织管理与审批

管理模块拥有用户、角色、委派范围、访问申请和审计查询规则。角色授予和成员状态变更经过领域规则判断。审批状态变更与对应审计记录必须在同一事务中提交。需要第二人复核的操作，由用例显式表达发起人、审核人和请求版本，不能由 HTTP handler 直接修改记录。

### 销售

销售模块拥有客户、跟进和商机生命周期。客户归属、可见范围、阶段前置条件、金额精度、赢单/丢单理由和摘要查询属于该领域。创建或更新业务记录时，领域用例校验租户和所有权，并把业务变更与审计事件放入一个事务。

### 跟踪、AI 与演示 OAuth

这些能力有不同的身份、数据保留、速率限制和部署开关。它们可以挂在同一个 API 进程中，但应由独立模块管理路由和配置。演示 OAuth 与业务登录隔离，不能向企业身份逻辑写入绕过路径。Tracking 管理令牌不能复用为企业会话。

## SQLite 与 PostgreSQL

两个适配器支持相同领域用例和可观察行为。SQL 方言、行锁、连接池、并发冲突、迁移语法和通知通道可以不同。这些差异留在适配器实现和集成测试中。

| 关注点     | SQLite 自托管                                              | PostgreSQL/Vercel                              |
| ---------- | ---------------------------------------------------------- | ---------------------------------------------- |
| 生命周期   | 持久 Node 进程打开一个文件数据库                           | Function 复用连接池，按数据库连接限制配置      |
| 并发与事务 | 单主机数据库租约、SQLite 事务和备份恢复                    | PostgreSQL 事务、并发审批检查与跨实例通知      |
| 实时事件   | 单实例有界事件日志和认证 WebSocket                         | PostgreSQL 通知、审计游标回退及独立流 Function |
| schema     | SQLite 版本化迁移、迁移前校验与恢复点                      | PostgreSQL 独立版本化迁移与迁移验证            |
| 部署约束   | 生产路径必须位于持久卷，不支持 Vercel ephemeral filesystem | 使用外部 PostgreSQL，不依赖 Function 本地文件  |

存储抽象应描述领域所需的原子操作，例如带条件的访问申请批准、业务记录与审计的联合提交、租户过滤查询。不要把通用 SQL 拼接器当成领域接口。若两种数据库对操作有不同并发语义，接口要说明冲突结果和重试行为。

迁移运行器由部署入口显式调用。开发启动与 Function 初始化不应在每个请求中重复迁移生产数据。升级和回滚以备份、迁移兼容窗口、恢复演练和旧版本读取行为为依据。API 返回成功不能替代真实环境的恢复验收。

## 当前代码映射

| 当前路径                                                          | 当前职责                                                                    | 目标位置                                                          |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `apps/admin-api/src/bootstrap/self-hosted.cjs` | 合并演示 OAuth、企业路由、Tracking、MongoDB 和传统 `/apis` 路由的自托管入口 | 再按领域拆出模块；当前文件仍直接组合 `server/src/enterprise`         |
| `apps/admin-api/src/modules/github-demo`、`api/github.js`、`server/src/github-oauth.cjs` | 自托管 OAuth 路由已迁入 API 应用；`api/github.js` 仍是默认站点 Function | 保留独立部署开关，不并入企业登录                                 |
| `apps/admin-api/src/modules/tracking/tracking-collect.js` 与自托管入口中的 Tracking 路由 | Tracking 处理、MongoDB 模型、速率限制和管理令牌                    | 存储适配器仍与自托管入口放在一起                                  |
| `packages/data/src/browser`                                       | 浏览器 HTTP 请求客户端                                                      | 继续由客户端数据包拥有                                            |
| `server/src/enterprise/domain.mts`                                    | 验证、权限、主体与业务错误等服务端核心规则                                  | 拆入 `modules/identity`、`modules/administration` 和公共 contract |
| `server/src/enterprise/service.mts`                                   | SQLite 服务端用例和事务                                                     | 按领域模块拆分用例，接入 SQLite adapter                           |
| `server/src/enterprise/postgres-service.mts`                          | PostgreSQL 服务端用例和事务，含与 SQLite 重复的规则                         | 与 SQLite 使用相同领域用例，差异留在 PostgreSQL adapter           |
| `server/src/enterprise/store.mts`、`postgres-store.mts`               | SQLite/PostgreSQL store 与事务执行                                          | `adapters/sqlite`、`adapters/postgres`                            |
| `server/src/enterprise/crm.mts`、`crm-schema.mts`                     | 销售查询、校验、schema 定义和持久化写入语句                                 | `modules/sales` 的用例/领域模式及两种数据库 adapter               |
| `server/src/enterprise/router.cjs`                                    | 企业 HTTP 路由、认证中间件、限流、AI 与销售请求映射                         | `transport/http`，路由按领域注册                                  |
| `server/src/enterprise/runtime.cjs`、`postgres-runtime.mts`           | 环境校验和数据库服务组装                                                    | `bootstrap/self-hosted.ts`、`bootstrap/vercel.ts`                 |
| `server/src/enterprise/events.*`、`postgres-events.*`                 | 各宿主的资源事件机制                                                        | 事件接口放在 API platform，传输/发布实现放入对应 adapter          |
| `apps/admin-api/src/bootstrap/vercel.ts`、`apps/admin-api/src/transport/vercel/resource-stream.ts` | Vercel HTTP catch-all 与资源流的实现；`apps/admin-api-vercel/api/*` 重新导出 | 部署根目录在兼容期仍是 `apps/admin-api-vercel`                      |
| `server/src/enterprise/*-db-admin.mjs`、`migrations.mts`              | 数据库管理、迁移、备份和恢复                                                | `apps/admin-api` 下 migration 与运维 CLI，运行时能力仍受部署约束        |

迁移期间可以保留现有 package name 和入口文件，将新模块逐步导出到旧入口。稳定后再更新 workspace、部署配置与 CLI。移动路径前须先盘点 Vercel 输出、Docker Compose、开发代理、测试路径和 `.env` 文件加载规则。

## 迁移次序

### 建立目标门禁

保持现有构建路径，先为 API 建立依赖关系检查与可运行的契约测试矩阵。新增统一 API 错误格式、请求上下文以及 tenant/principal 的类型边界。记录 API 的当前端点、权限、持久化对象与部署宿主，作为迁移对照表。

### 先迁移一条完整业务链

以销售客户和商机作为试点。它已经贯通企业路由、租户授权、SQLite/PostgreSQL 存储和前端 contracts。抽离领域用例和 Repository 接口，让两个数据库适配器通过同一测试契约运行。保留现有 URL 和响应语义，再考虑改变客户端接口。

试点成功条件包括两种数据库运行相同的权限、数据隔离、审计回滚和业务状态测试。契约测试应启动真实测试数据库驱动或等价集成数据库，不使用只替代实现的 mock 来证明事务正确。

### 按领域迁移

依次迁移身份、组织管理与审批、Tracking、AI 和演示 OAuth。每个领域先明确归属、权限规则、错误语义、事务范围和租户键，再迁移 HTTP 路由和数据库表操作。不得把一批同名文件整体搬进新目录后再重新分辨职责。

### 收敛宿主和旧包

SQLite Node 服务和 Vercel PostgreSQL Function 最后改为从 `apps/admin-api` 载入各自 bootstrap。保留部署入口可观察到的健康检查、WebSocket/SSE、头部、错误码、限流和 CORS 行为。所有消费者与 CI 更新完成后，删除 `api` 和 `server` 中的旧业务实现与跨目录引用。

## 验收标准

- SQLite 与 PostgreSQL 的领域契约测试使用相同场景覆盖租户隔离、审批并发、审计事务和销售阶段变更。
- 每个受保护 endpoint 都经过请求主体、活动租户、权限和数据范围检查。权限拒绝由服务端用例测试直接覆盖。
- HTTP、WebSocket 或 Vercel handler 只负责协议和依赖组合，领域权限不依赖客户端 header 断言。
- 数据库迁移有版本顺序、重复执行保护、失败恢复策略和 fixture/升级测试。生产升级前通过备份恢复演练。
- 两个宿主分别通过本地构建、集成测试、环境配置 fail-fast 检查和部署产物验证。
- API 改动不会使客户端 `packages/data` 依赖服务端实现。共享 contract 不携带 SQL、数据库行类型、secret 或服务器对象。

目录迁移与测试通过只代表代码结构达到目标。生产数据库、密钥、网络拓扑、RPO/RTO 和多实例负载需要部署 owner 在目标环境单独验收。
