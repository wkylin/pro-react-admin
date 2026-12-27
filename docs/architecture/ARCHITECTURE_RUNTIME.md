# 运行时链路与信任边界

本文描述当前仓库的运行行为。静态目录与依赖方向见[技术架构](./ARCHITECTURE.md)，接口字段见[企业资源](../operations/ENTERPRISE.md)与[API](../operations/API.md)，单实例部署示例见[Vercel 与 SQLite](../deployment/VERCEL_SQLITE.md#选择部署方式)。这些链路不表示生产环境已完成上线验收。

## 身份切换与撤权

```mermaid
sequenceDiagram
  actor User as 用户
  participant UI as 企业账户菜单
  participant API as 企业 API
  participant DB as SQLite
  participant Session as 浏览器会话与 SessionScope
  participant Permission as PermissionService
  participant Admin as 管理 Provider / WS
  User->>UI: 选择已有成员组织
  UI->>API: POST /api/auth/session/tenant (会话 Cookie + CSRF)
  API->>DB: 事务内重验身份和目标有效成员关系
  DB-->>API: 更新当前 session 的活动组织并记录审计
  API-->>UI: 目标组织资料，不返回新 token
  UI->>Session: 保存新 tenantId 并发出 session-changed
  Session->>Admin: 销毁旧页面、Tabs、KeepAlive、缓存及 WS
  UI->>Permission: 重新获取目标组织权限
  Session->>Admin: 新 Provider 申请票据并连接 WS
```

目标成员关系不存在时 API 返回 403，旧组织页面保持当前会话。客户端会在切换请求返回后核对发起时的身份，避免旧请求覆盖另一标签页或同页新身份。企业浏览器身份标识使用 tenant 与 user ID；同一 origin 只有一个活动浏览器身份。服务端每次业务请求重新读取会话、成员状态和角色，`X-Tenant-ID` 不能改变授权租户。角色或用户失效事件会触发权限快照刷新；断线期间由权限缓存到期或窗口聚焦补偿，服务端授权立即按当前数据库状态判断。来源：[账户切换](../../packages/app-shell/src/layouts/proHeader/index.tsx)、[会话](../../packages/auth/src/browser/model/session.ts)、[权限](./USER_ROLE_PERMISSION.md)。

## 写入与资源失效

```mermaid
sequenceDiagram
  actor Editor as 当前操作者
  participant Client as 管理 DataProvider
  participant API as 企业 HTTP Router
  participant DB as 服务层 / SQLite
  participant Hub as 单进程事件通道
  participant Other as 其它已连接管理页
  Editor->>Client: 创建、更新或删除用户/角色
  Client->>API: 会话 Cookie + CSRF 写请求
  API->>DB: 重验权限；事务提交业务写入和审计
  DB-->>API: 成功结果
  API->>Hub: 提交后发布主资源和 audit 失效
  API-->>Client: 写入响应
  Client->>Client: 失效本地相关资源缓存
  Hub->>Other: 按活动租户与读取权限发送失效事件
  Other->>Other: 失效缓存，已订阅列表重新读取
```

写事务失败不会发布失效。浏览器以 Cookie 和 CSRF 向 `/api/events/ticket` 申请 30 秒一次性票据，以 `pro-admin-events-v1` 建立 WS 后在认证消息中发送票据；URL 与子协议不携带会话令牌。服务端不发送记录值、用户 ID 或租户 ID。客户端断线后退避重连并带上游标；首次连接、进程重启或回放窗口丢失时收到 `reset`，清理当前身份下全部资源缓存。SQLite 的事件日志只在单个 API 进程内；PostgreSQL 使用数据库 `LISTEN/NOTIFY`，连接故障时客户端按审计游标轮询，详见 [Vercel + Neon](../deployment/VERCEL_NEON_ENTERPRISE.md)。

WS 断开期间，已渲染的列表可能继续显示旧值。缓存 15 秒 TTL 仅在下一次读取时生效，不会自行触发页面刷新；手动刷新、后续读取或重连后的失效通知才会更新可见内容。角色或用户失效事件还会触发权限快照刷新；断线期间由权限 TTL 和窗口聚焦补偿。来源：[缓存实现](../../packages/data/src/cache.ts)、[事件客户端](../../packages/data/src/browser/resourceEvents.ts)、[HTTP 发布](../../server/src/enterprise/router.cjs)、[事件服务](../../server/src/enterprise/events.cjs)。

## Remote 加载与兼容

Shell 先请求 Remote 同目录的 `remote-manifest.json`，校验 schema、名称、协议和共享依赖，再加载 `remoteEntry.js`。加载最多尝试两次；失败展示不可用状态，整页刷新会重新建立 Federation 运行时并重新检查 manifest。Bridge 的 `mfe:*` 消息只在 Host/Remote 浏览器上下文传递，企业资源 WS 是独立服务端协议。完整构建与缓存规则见[微前端部署](../deployment/MFE_DEPLOYMENT.md)。

| 契约              | 当前支持                                                | 不兼容时的行为                                               |
| ----------------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| 静态业务模块      | manifest v2，宿主版本范围和能力声明在装配前校验         | v1、未知版本、依赖/路由/权限冲突直接拒绝装配；无运行期协商   |
| Federation Remote | Host 校验当前 manifest、协议和 sharedDependencies       | 拒绝注入不兼容 entry，页面展示 Remote fallback               |
| 企业数据库        | SQLite 要求当前 schema；PostgreSQL 可校验并兼容部分旧版本，以显式迁移升级 | 未知或不兼容的 schema 拒绝启动；旧 artifact 回滚须恢复兼容快照 |
| 资源事件          | SQLite 单实例有限重放；PostgreSQL 通知与轮询回退       | 游标不可续接时全量失效；跨实例顺序和恢复须在目标环境验证     |

模块 v2 的迁移字段只声明数据版本、checksum、备份及回滚要求，不在浏览器执行迁移。数据库升级与旧 artifact 回滚必须遵守[恢复 runbook](../runbooks/ENTERPRISE_RECOVERY.md)。

## 信任与故障边界

| 边界            | 当前约束                                                                                                     | 失败或运营动作                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| 浏览器到 API    | 浏览器以 HttpOnly Cookie 携带企业会话，写请求附带 CSRF；localStorage 保存会话元数据和跨标签页共享的 CSRF 令牌，但不保存会话 Cookie。服务端以会话表、活动租户和当前角色授权；生产须 HTTPS 与精确 CORS origin | 401 清当前请求身份，403 保留会话；不能以隐藏按钮代替服务端权限         |
| 浏览器到事件 WS | HTTP 票据绑定 session/principal/tenant，WS 事件仍按当前读取权限过滤                                          | 4401 清理失效会话；其它断线退避重连，期间页面可能显示旧值              |
| Host 到 Remote  | Remote JavaScript 在 Host 页面上下文运行；manifest 校验的是兼容性                                            | 不可信代码需独立 origin 的 iframe；跨域脚本地址本身不提供沙箱          |
| API 到 SQLite   | 单 API 实例和持久卷；业务写入、相关会话撤销和审计在事务内                                                    | schema 异常拒绝启动；按恢复 runbook 校验备份、恢复与旧版本回滚         |
| 构建到部署      | API/Remote 浏览器地址属于构建配置，服务端管理 token 与数据库路径留在服务器                                   | 环境切换需要重新构建或经验证的运行时配置方案；不得把密钥注入浏览器产物 |

Sentry、Web Vitals 和当前监控盲区见[可观测性](../operations/OBSERVABILITY.md)。真实部署 RPO/RTO、跨实例事件的目标环境验收和第三方插件隔离仍是未完成的架构门禁。
