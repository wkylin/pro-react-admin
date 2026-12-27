# API 与埋点 helper

后台 API 由 `apps/admin-api` 提供，包含 GitHub 演示登录、埋点采集/管理，以及显式启用的企业业务后端。根目录 `api/` 只保留默认站点 Vercel OAuth Function 和本地 SQLite 演示库目录。企业领域规则、租户身份、RBAC、持久化用户/角色与事务审计在 `server/src/enterprise`；业务核心使用 Node 22.22.2+ 原生 TypeScript，支持自托管 SQLite 和 Vercel PostgreSQL；自托管 HTTP adapter 使用 CommonJS。公司资质等其它业务接口仍需独立接入。

```bash
pnpm --filter @pro-react-admin/admin-api dev
```

该命令读取根 .env.development.local，默认监听 127.0.0.1:5200；端口被占用时递增。前端 `pnpm --filter @pro-react-admin/showcase dev` 与 `pnpm --filter @pro-react-admin/admin dev` 的开发代理指向该 API。没有自定义业务库或外部 API 时，admin-api 启动器启用隔离的 SQLite 演示租户；生产监听 0.0.0.0，端口依次取 TRACKING_API_PORT、PORT、5200。

## 接口

| 方法   | 路径                      | 访问                                             |
| ------ | ------------------------- | ------------------------------------------------ |
| POST   | /api/tracking/collect     | 批量采集，JSON body 上限 1 MiB，进程内 IP 限速   |
| GET    | /api/tracking/events      | 查询事件，需管理 token                           |
| GET    | /api/tracking/stats       | 统计，需管理 token                               |
| DELETE | /api/tracking/events      | 清空，需管理 token                               |
| POST   | /apis                     | 保存 URL/延迟记录，需管理 token 与已连接 MongoDB |
| GET    | /api/demo/github/config   | 演示 OAuth 是否可用                              |
| GET    | /api/demo/github/start    | 发起授权并设置一次性 state cookie                |
| GET    | /api/demo/github/callback | 服务端验证 state、交换 code 并设置会话 cookie    |
| GET    | /api/demo/github/session  | 读取已验证的演示用户资料                         |
| DELETE | /api/demo/github/session  | 注销演示会话，要求应用同源 Origin                |
| POST   | /api/events/ticket        | 企业 Cookie 或 Bearer 会话申请一次性 WS 票据     |
| WS     | /api/events               | 自托管企业资源失效订阅，需票据和可信 Origin      |
| WS     | /api/resource-stream      | PostgreSQL 资源失效订阅，需票据和可信 Origin     |
| GET    | /api/events/poll          | PostgreSQL 资源失效轮询，需企业会话              |

管理端支持 `Authorization: Bearer ...` 或 X-API-Key，使用 timingSafeEqual 比较并返回 no-store；缺配置返回 503，凭据不符返回 401。采集接口不使用该管理鉴权，不应把它暴露成管理读写接口。

CORS 只允许配置的可信 origin（开发额外允许 loopback），允许 credentials 以兼容 Axios 默认配置，并由中间件响应 Authorization/X-Tenant-ID/X-CSRF-Token 的预检。没有使用通配 origin。浏览器企业身份使用 HttpOnly Cookie；非浏览器测试仍可使用 Bearer。

## 服务端变量

| 变量                                                     | 行为                                                                                         |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| TRACKING_STORE                                           | memory 或 mongodb；开发默认 memory，生产默认 mongodb                                         |
| MONGODB_URI                                              | mongodb 模式必需；连接失败时该模式启动失败                                                   |
| TRACKING_ADMIN_TOKEN                                     | 埋点管理与 /apis 所需凭据                                                                    |
| CORS_ORIGINS                                             | 逗号分隔可信 origin；生产至少一个，开发允许 loopback                                         |
| TRACKING_RATE_WINDOW_MS                                  | 限速窗口，默认 60000                                                                         |
| TRACKING_RATE_LIMIT                                      | 每 IP 窗口内请求数，默认 60                                                                  |
| TRACKING_API_PORT / PORT                                 | 监听端口                                                                                     |
| GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET                  | GitHub OAuth App 凭据，仅 API 服务端读取                                                     |
| GITHUB_DEMO_CALLBACK_URL                                 | GitHub OAuth App 中注册的精确回调 URL                                                        |
| GITHUB_DEMO_APP_URL                                      | 同源演示前端根 URL，可包含部署子路径                                                         |
| GITHUB_SESSION_SECRET                                    | 至少 32 字节的随机签名密钥，仅服务端使用                                                     |
| ENTERPRISE_ENABLED                                       | true 才启用真实业务 API；通用 API 默认关闭，两个 Enterprise 开发启动命令自动启用本地真实模式 |
| ENTERPRISE_DB_PATH                                       | 开发默认 api/data/enterprise.sqlite；生产必填持久卷路径                                      |
| ENTERPRISE_SESSION_TTL_MS                                | 默认 28800000；范围 300000..604800000                                                        |
| ENTERPRISE_TOTP_KEY                                      | 32 字节随机密钥的 64 位十六进制，仅服务端保存                                                |
| ENTERPRISE_TOTP_KEY_PREVIOUS                             | 轮换 TOTP 密钥时读取旧密文的上一把密钥，格式与当前密钥相同                                   |
| DATABASE_URL / ENTERPRISE_DATABASE_URL                   | Vercel PostgreSQL 连接地址                                                                   |
| DATABASE_URL_UNPOOLED / ENTERPRISE_DATABASE_URL_UNPOOLED | PostgreSQL 资源流使用的直连地址                                                              |
| ENTERPRISE_API_TARGET                                    | Webpack 开发企业 API 代理目标，默认本地 API 端口                                             |

内存埋点存储重启丢失，埋点 IP 限速在进程内。企业登录 IP 限速和 TOTP 账号限次由企业数据库保存；未注入持久限速器的路由回退到进程内限速。MongoDB tracking_events 有查询索引与 90 天 _receivedAt TTL。反向代理须正确处理身份、来源与 API 路径；不要将 TRACKING_ADMIN_TOKEN、client secret 注入浏览器包。

开发 Webpack 的 /api/tracking 代理在服务端注入管理 header，仅用于本地开发。静态部署不会继承该代理；生产管理页面需要真实身份鉴权和服务端代理。Webpack 与 Vite 都将 `/api/demo/github` 同源代理到配套 API。GitHub OAuth App 的 Authorization callback URL 必须与 `GITHUB_DEMO_CALLBACK_URL` 完全一致，例如 `http://localhost:8080/api/demo/github/callback`；`GITHUB_DEMO_APP_URL` 对应 `http://localhost:8080/`。五项配置缺一或前后端不同源时，演示登录入口不显示。Vercel 默认站点使用单独打包的同源函数，配置和发布流程见 [Vercel GitHub 登录](../deployment/VERCEL_GITHUB_LOGIN.md)。纯静态 GitHub Pages 没有 API，不能启用此入口。

此流程仅用于 `REACT_APP_USE_MOCK=true` 的演示页面。API 验证五分钟有效的签名 `state` Cookie，并使用 PKCE S256 交换授权码和读取 GitHub 用户；GitHub access token 不返回浏览器。八小时演示会话使用带签名的 HttpOnly、SameSite=Lax Cookie，HTTPS 环境另加 Secure；浏览器只缓存公开资料且刷新时重新验证。演示权限固定为普通用户，不能访问企业 API 或自动关联租户。Cookie 可跨无共享内存的 Vercel Functions 实例验证；退出清除浏览器 Cookie，签名密钥轮换会使原有会话失效。

## 企业业务接口边界

用户、角色、租户与审计页面通过 DataProvider 接入 `/api/admin/...`，接口与资源结构、初始化配置见[企业资源](./ENTERPRISE.md)。企业登录使用 POST /api/auth/login。忘记密码使用 POST /api/auth/password-resets，只提交租户和邮箱；另一名管理员通过 GET /api/admin/password-resets 和 POST /api/admin/password-resets/:id/decision 审批，批准时设置新密码。启用验证器的账号在密码正确后还需动态码或一次性恢复码，签发会话前由服务端校验。`/api/auth/totp` 提供当前身份的绑定、启用、恢复码更新与停用，完整流程见[企业登录验证器](./ENTERPRISE.md#企业账号登录验证器-totp)。当前会话 GET/DELETE /api/auth/session；GET /api/auth/session/tenants 仅列出当前身份可用组织，POST /api/auth/session/tenant 在已有成员关系间切换。平台管理员的 `GET/POST /api/admin/tenants`、`GET/PATCH/DELETE /api/admin/tenants/:id` 用于跨租户管理；DELETE 停用租户并撤销会话，保留数据。授权使用 GET /api/permissions/current，角色目录使用 GET /api/roles。其它企业 API 要求 Cookie 或 Bearer 会话；X-Tenant-ID 可选但必须与会话一致。Cookie 写请求还必须携带 `X-CSRF-Token`。Tracking 管理 token、GitHub token、浏览器演示邮箱均不能访问企业服务。

HTTP adapter 管理鉴权入口、no-store 和每 IP 登录限速；SQLite `service.mts` 和 PostgreSQL `postgres-service.mts` 负责业务授权与事务审计，领域操作分布在 CRM、控制面和目录模块；两套迁移与 store 分别维护各自 schema。业务核心执行 `pnpm run typecheck:api`，真实 HTTP 回归执行 `pnpm run test:api`。

自托管 SQLite 数据库和日志需要同一主机持久卷；生产配置缺失、未知或待迁移 schema 时拒绝开启。Vercel 运行路径使用 PostgreSQL，相关配置与迁移见[企业资源](./ENTERPRISE.md)。schema v2 分离 principal 与组织成员关系；v5 单独保存平台管理员授权。首次初始化显式运行 `pnpm run api:bootstrap`（先迁移，再创建管理员），不会在启动时创建默认密码；生产平台身份需运维人员执行 `api:platform-admin grant`。离线迁移、带 manifest 的备份校验和恢复命令见[企业 SQLite 运维](./ENTERPRISE.md#sqlite-迁移备份与恢复)。业务与会话持久化不依赖 TRACKING_STORE。停用/重置密码等撤销与审计同事务，数据库触发器限制审计为追加；数据库管理员仍有修改权限，不是外部防篡改存储。OIDC 适配器默认关闭；跨组织身份关联仍只接受已绑定的 `(issuer, subject)`，不按邮箱自动合并。邀请预览和接受使用 GET /api/auth/invitations/preview 与 POST /api/auth/invitations/accept；登录后改密使用 POST /api/auth/password。客户导入导出审批使用 GET /api/admin/crm/transfers 与 POST /api/admin/crm/transfers/:id/decision。SCIM 默认关闭；管理员通过 GET/POST/DELETE /api/admin/scim 查看、签发或撤销租户令牌，身份源再用 Bearer 令牌访问 /api/scim/v2/Users 与 /api/scim/v2/Groups。部门层级使用 GET/POST /api/admin/departments、PATCH/DELETE /api/admin/departments/:id 和 GET /api/admin/departments/:id/members；成员归属使用 PATCH /api/admin/users/:id/department。

### 常用企业接口

以下路径以 `/api` 为前缀。除邀请预览与接受以及 SCIM 外，均要求当前企业会话；Cookie 写操作还要求 CSRF，实际权限及租户范围由服务端校验。

| 用途                     | 方法与路径                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 自助改密、解锁和会话管理 | `POST /auth/password`、`POST /auth/session/unlock`、`GET /auth/sessions`、`DELETE /auth/sessions/:id`、`POST /auth/session/refresh`                                              |
| 邀请                     | `GET/POST /admin/invitations`、`POST /admin/invitations/:id/revoke`；公开预览和接受为 `GET /auth/invitations/preview`、`POST /auth/invitations/accept`                           |
| 部门与成员               | `GET/POST /admin/departments`、`PATCH/DELETE /admin/departments/:id`、`GET /admin/departments/:id/members`、`PATCH /admin/users/:id/department`                                  |
| 成员离职、验证器恢复     | `POST /admin/users/:id/offboard`、`POST /admin/users/:id/totp-reset`                                                                                                             |
| 审计完整性与归档         | `GET /admin/audit/integrity`、`POST /admin/audit/archive`、`GET /admin/audit/archives`                                                                                           |
| 审计 Webhook             | `GET/PUT /admin/audit/webhook`                                                                                                                                                   |
| 客户联系人、任务与关系   | `GET/POST /admin/crm/customers/:id/contacts`、`GET/POST /admin/crm/customers/:id/tasks`、`POST /admin/crm/tasks/:id/complete`、`GET/POST /admin/crm/customers/:id/relations`     |
| 客户合并、导入导出       | `POST /admin/crm/customers/merge`、`POST /admin/crm/customers/import`、`GET /admin/crm/customers/export`、`GET /admin/crm/transfers`、`POST /admin/crm/transfers/:id/decision`   |
| SCIM 凭据及目录          | `GET/POST/DELETE /admin/scim`；使用单独租户 Bearer 令牌访问 `GET/POST /scim/v2/Users`、`GET/PATCH /scim/v2/Users/:id`、`GET/POST /scim/v2/Groups` 和 `PATCH /scim/v2/Groups/:id` |
| 微前端需求与测试         | `GET/POST /admin/mfe-workflow/requirements`、`GET/PATCH /admin/mfe-workflow/requirements/:id`；`GET/POST /admin/mfe-workflow/test-tasks`、`GET/PATCH /admin/mfe-workflow/test-tasks/:id` |

`POST /auth/session/unlock` 校验当前密码并返回解锁结果；锁屏由前端实现，并非服务端锁定会话。部门最多八级，一人最多归属一个部门；同部门范围只匹配直接部门，不包含下级。

微前端业务接口使用企业会话与租户，需求和测试任务分别要求 `mfe-requirement:read/create/update`、`mfe-test:read/create/update`。创建或完成测试任务还要求 `mfe-requirement:read`；测试操作会在同一事务中更新关联需求状态并写审计。列表最多返回 500 条，当前没有分页和实时跨设备推送；跨设备打开页面需要重新查询。部署前必须先完成 SQLite v15 或 PostgreSQL v12 迁移。

需求已有测试任务时，状态按全部测试结果汇总：有失败则为失败，否则有待测任务则为测试中，全部通过才为通过。此时手工修改需求状态返回 `409 requirement_has_tests`；测试结果只能通过测试任务接口更新。

审计归档每次最多复制 1000 条到同一数据库，保留原始审计行；它不是外部归档。Webhook 只接受可公开访问的 HTTPS 地址，投递通过 outbox 尝试并在失败后等待后续触发，不能当作已具备独立持续投递服务。

客户导入导出在存在独立审批人时创建审批申请，导入审批通过后执行，导出审批通过后由申请人再次请求并消费；没有独立审批人时直接执行。联系人、任务、客户关系、合并和客户导出按当前成员的客户行范围检查；关系两端、合并受影响的关联记录也须在相应范围内。导出在应用范围过滤后限制最多 5000 条，审批后下载时重新检查当前范围。联系人和导出结果按字段权限隐藏邮箱和电话；客户搜索不使用当前成员无权查看的邮箱或电话字段。

### 企业资源 WebSocket

客户端先以现有企业会话（浏览器 Cookie，测试可用 Bearer）调用 `POST /api/events/ticket`。返回的 256-bit 随机票据保存 30 秒、仅能消费一次，并绑定当前 session、principal 和 active tenant；WS URL 与 `Sec-WebSocket-Protocol` 都不携带 session bearer。客户端使用票据响应的路径（自托管为 `/api/events`，PostgreSQL 为 `/api/resource-stream`）和子协议 `pro-admin-events-v1`；HTTPS 环境使用 `wss://`。打开后第一帧必须发送：

```json
{ "type": "authenticate", "ticket": "<one-time-ticket>", "lastEventId": "<optional-cursor>" }
```

服务端对 Origin 使用与 CORS 相同的精确 allowlist。握手后 5 秒未认证、重复/过期票据、越权租户或错误消息会关闭连接。票据申请按 session 限速；服务端限制 pending/active 连接与消息大小。

v1 只发送无业务数据的租户资源失效：`resource.invalidate` 的 `resource` 是 `users`、`roles`、`audit` 或 `access_requests`。管理写入成功提交后才发布主资源与审计失效；读取权限分别要求 `user:read`、`role:read`、`audit:read`、`access:read`，由服务端当前 session/role 和资源范围再检查。事件 ID 使用租户独立 epoch 与单调序号，不包含 tenant ID 或记录 ID。

自托管 SQLite 使用进程内事件窗口：初次连接、进程重启或游标超出最近 1000 条窗口时发送 `reset`，可续接时仅重放同租户且当前角色可读的事件。session 定期重新验证，停用、注销或切换组织会关闭连接。

PostgreSQL 路径通过数据库通知传递资源失效和审计游标；浏览器无法连接资源流时，可用 `GET /api/events/poll?cursor=...` 回退轮询。轮询基于租户审计序号，首次无游标返回当前游标；单次超过 100 条时返回 `reset`。客户端切换传输时先刷新全部资源。两种实现都只传资源失效信息，不传记录内容，也不应当作通用持久消息队列。

### Web Vitals 字段

Tracking 插件使用 `web-vitals` 收集 TTFB、FCP、LCP、INP、CLS 的页面级指标，记录 value、delta、unit、rating 和 navigation type，不上传 DOM 元素归因。统计接口按最近 24 小时返回 count/avg/min/max/p75 和评级数量；MongoDB 不支持 `$percentile` 时保留其余统计并省略 p75。真实设备的 P75 仍须在目标部署收集足够有效流量后评估；本地浏览器或合成构建不代表真实设备基线。
