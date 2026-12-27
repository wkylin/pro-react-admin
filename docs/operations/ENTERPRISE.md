# 企业资源与数据接入

## 可运行入口

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/admin dev
BUILD_TOOL=webpack pnpm --filter @pro-react-admin/admin build
PROJECT=admin pnpm run serve:dist
pnpm run test:e2e:enterprise
```

企业入口包含工作台、用户管理、角色管理、访问审批、审计日志、登录验证器、持久化销售工作区、通知中心和技术底座助手。助手接口是 `POST /api/ai/assistant/chat`，模型密钥只放在 API 进程的 `ASSISTANT_API_KEY`、`DEEPSEEK_API_KEY` 或 `XAI_API_KEY` 中。通知中心在 admin 真实模式从 `/api/admin/notifications` 读取当前成员的站内通知；showcase 仍使用当前实例内存。`notification:read` 控制页面访问。真实模式可标记已读、删除和导出；创建和编辑仅保留在演示模式。完整展示应用还提供内存 CRM 和业务页面模板。企业入口的 Mock 模式不装配通知中心、内存 CRM、销售、助手或页面模板。显式 Mock 模式使用 `admin@test.com` 超级管理员账号和 `reviewer@test.com` 独立审批人账号，账号登录说明见[快速上手](../development/GETTING_STARTED.md#演示配置与账号)。演示 Provider 在同一页面运行期间保留数据，账号切换后可继续审批，刷新页面后重置；演示角色编辑不改变固定测试账号的登录权限。登录验证器只用于真实企业账号，公开演示账号不提供浏览器内的伪安全绑定。

Enterprise 开发和构建默认使用真实租户登录。分别启动 admin-api 与 admin；没有自定义数据库或远端 API 时，API 启动器创建隔离的 SQLite 演示租户 `demo` / `admin@demo.local` / `DemoAdmin123!`，登录页可一键填入，重启后仍保留数据。开发 Web 绑定回环地址。需要查看浏览器演示 Provider 时，显式传入 `REACT_APP_USE_MOCK=true`；公开展示项目及 Pages 演示构建仍保留 Mock 登录和数据。

默认本地演示库为 `api/data/enterprise-demo.sqlite`。首次播种创建 `demo` 租户和 `admin@demo.local` 管理员；其他成员和部门取决于当前持久化演示库中的操作记录，不保证在全新库中存在。

## 平台租户与权限管理

企业入口的“租户管理”显示所有租户 ID、名称、初始管理员邮箱、成员数和状态。仅被运维人员明确授予平台管理员身份的账号可以访问；普通 `tenant-admin` 的 `*:*` 仍只覆盖当前租户。新建租户须同时填写初始管理员姓名、邮箱和至少 12 位密码；租户 ID 创建后不可修改。编辑可改名称或状态；“删除（停用）”会撤销目标租户会话，保留成员和审计数据，可编辑状态重新启用。当前登录租户不能被停用。平台操作写入审计。

本地 `demo` 管理员由开发启动器自动授予平台身份。自建数据库先运行 `pnpm run api:bootstrap`，再由有数据库主机访问权限的运维人员执行以下命令；不要把平台授权开放为 HTTP 接口：

```bash
pnpm run api:platform-admin grant --tenant acme --email admin@example.com
```

命令读取 `.env.development.local` 中的数据库路径；生产主机应在相同服务端环境下直接执行 `node server/src/enterprise/platform-admin.mjs grant --tenant acme --email admin@example.com`。移除平台身份可使用 `revoke`，但最后一位平台管理员不能被移除。平台身份绑定到不可复用的 principal ID，改动立即在后端生效。版本 5 的 `platform_admins` 表需先迁移；现有自建库按下方离线迁移流程操作，本地隔离演示库由启动器自动备份并迁移。

“权限管理”菜单使用已有角色授权编辑器。权限通过角色分配给租户成员，用户和角色的资源范围及独立审批继续由服务端检查；`tenant:*` 是平台专用授权，不在普通角色编辑选项中。该页面不允许租户管理员扩大自己的平台权限。

## 已实现行为

用户支持列表、查询、分页、按姓名排序、添加、编辑、停用和删除。角色支持列表、查询、分页、创建、修改权限与资源范围和删除；访问变更可预览、提交并由独立人员审批。演示 Provider 拒绝重复邮箱/角色代码、无效角色引用，以及删除仍有成员的角色。用户编辑的角色选择目前最多加载 200 个角色；大规模组织应接入按需搜索接口。

每次成功演示写操作生成只读审计，最多保留 500 条。列表在卸载或查询变化时取消旧请求，失败展示重试；分页会在删除导致页码失效后调整。修改失败保留表单输入。页面与操作分别检查 user/role/audit 权限，支持中英文与移动端。

浏览器演示审计用于功能验证，不具备服务端不可篡改性。下面的真实模式由 `server/src/enterprise` 执行账号停用、会话撤销、授权与事务审计。

## 启动真实业务模式

要求 Node 22.22.2+，使用 Node 原生 TypeScript/SQLite；无需新增数据库依赖。根 `.env.development.local` 示例，初始化密码应使用你自己的值：

```dotenv
REACT_APP_USE_MOCK=false
APP_BASE_URL=
ENTERPRISE_ENABLED=true
TRACKING_STORE=memory
ENTERPRISE_BOOTSTRAP_TENANT=acme
ENTERPRISE_BOOTSTRAP_TENANT_NAME=Acme
ENTERPRISE_BOOTSTRAP_NAME=Administrator
ENTERPRISE_BOOTSTRAP_EMAIL=admin@example.com
ENTERPRISE_BOOTSTRAP_PASSWORD=<至少12个字符的自选密码>
ENTERPRISE_TOTP_KEY=<64位十六进制密钥>
```

```bash
pnpm run api:bootstrap
pnpm --filter @pro-react-admin/admin-api dev
```

初始化命令一次性创建租户和 `tenant-admin`，已有同名租户返回冲突，不重置账号或密码。初始化后删除环境文件中的 `ENTERPRISE_BOOTSTRAP_*`；服务启动不读取这些变量。开发启动器只在没有自建数据库、引导变量或外部 API 时播种隔离的演示库；自建数据库和生产环境不会自动播种。新租户由运营人员重复执行初始化命令，账号按租户独立；相同邮箱在不同租户可有不同密码和权限。登录表单填写 tenant ID、邮箱和密码；退出后可登录另一个租户。

自建租户的默认数据库 `api/data/enterprise.sqlite` 已被 Git 忽略；自动演示库为 `api/data/enterprise-demo.sqlite`。默认演示库被占用时，新本地实例会使用 `enterprise-demo-<API 端口>.sqlite` 等独立文件；SQLite 没有端口，不会共享同一文件的写入。各演示库重启/刷新都保留自己的数据。可通过 ENTERPRISE_DB_PATH 指定自建数据库位置；自建库被占用时会报错，不会自动切换。服务端密码使用随机盐 scrypt；数据库只保存随机会话令牌的哈希。浏览器默认通过 HttpOnly Cookie 接收会话，登录 JSON 不返回令牌；显式请求 Bearer 传输时才在响应中返回令牌。固定演示密码仅适用于本地开发库。管理页可设置新用户密码或重置现有密码，密码不会出现在列表/审计响应；省略密码创建的用户没有可用本地登录凭据。

## 服务端授权与一致性

一个会话同一时刻只绑定一个活动租户，默认有效期 8 小时并支持滑动续期，默认空闲超时 30 分钟。所有查询和写入强制使用服务端会话中的 tenant_id；可选 X-Tenant-ID 必须与会话一致，客户端不能用 header、body 或他租户 ID 改变范围。每次请求重新读取用户状态和角色权限，不缓存授权结论。停用/删除成员、改变角色/邮箱或重置该成员的本地密码会撤销该组织内对应会话；角色权限修改对现有会话的下一次服务请求生效。

schema v2 将 `principals`（身份）与 `users`/`tenant_memberships`（组织成员资料、组织角色和状态）分开，并保留租户内的本地密码凭据。活动组织由服务端 session 行的 tenant_id/user_id 表示。迁移时每条旧 user 独立创建 principal；不会按邮箱合并，也不会改变旧邮箱、角色、状态、密码、会话或审计记录。组织间的身份关联不能通过客户端提交 principalId/tenant header 建立。OIDC 适配器按 `(issuer, subject)` 查找已绑定身份，未配置 `OIDC_ISSUER`、`OIDC_CLIENT_ID`、`OIDC_REDIRECT_URI`、`OIDC_APP_URL` 时保持关闭；生产还需要 `OIDC_PRODUCTION_ENABLE=true`。未绑定身份不能登录，也不会按邮箱自动合并或从 IdP claims 创建成员/角色。建议的身份键、显式绑定和本地角色默认见[OIDC 决策 ADR](../decisions/ADR-001-oidc-identity-and-tenant-roles.md)；此 ADR 待 owner 批准，生产 SSO 仍关闭。

若身份已经由可信运营流程关联到多个组织，账户菜单会列出当前身份的有效组织，并可切换工作区。`GET /api/auth/session/tenants` 只返回该 principal 的有效成员组织；`POST /api/auth/session/tenant` 将当前 session 切到其中一个成员关系。目标状态、角色和成员资格仍从数据库读取，切换后前端销毁旧工作区页面/缓存并重新获取权限。组织切换接口不合并账号、不允许客户端指定角色，也不返回新 bearer token。管理员邀请走独立的邀请接口。登录仍按“组织 + 邮箱 + 组织内本地密码”；组织间密码可不同，管理员重置密码只影响该组织成员，不会覆盖另一个组织的凭据。

角色权限必须来自路由策略和用户/角色 CRUD 权限目录，支持 `resource:*` 与 `*:*`；操作者只能授予自己已有的权限，也不能修改拥有更高权限的用户/角色。内置 tenant-admin 角色受保护，最后一名有效租户管理员不能停用、删除或降级。服务端校验唯一邮箱/代码、角色引用、排序白名单、分页和输入字段，不接收客户端 tenant_id/id/审计字段。

SQLite 业务写入、相关会话撤销和审计插入使用 `BEGIN IMMEDIATE` 事务；PostgreSQL 使用数据库事务。审计失败时整个操作回滚。初始化、登录、注销也记录审计。审计 API 只读，数据库触发器拒绝 UPDATE/DELETE；拥有数据库文件管理权限的人仍能绕过触发器，不等于 WORM 或外部合规审计。

登录有每 IP 每 10 分钟 20 次的限速，SQLite 与 PostgreSQL 都把计数写入 `login_rate_limits`；已验证密码的账号若开启 TOTP，还受按 principal 持久保存的每 10 分钟 10 次验证码尝试限制。失败密码返回统一 `invalid_credentials`，只有密码正确时才提示需要验证器。生产应经 HTTPS/可信反向代理访问；当前默认信任直连 IP，代理后的共享 IP 限速需由部署方合理配置边缘策略。已有跨组织成员关系、活动组织切换与自助 TOTP。OIDC 适配器默认关闭；已绑定身份可登录，解绑需要重新认证，且不能移除最后一种本地凭据。尚无自助注册，以及供管理员使用的跨组织账号关联/解绑流程。

### 账号生命周期

- **邀请入职**：有 `user:create` 权限的成员在“成员邀请”中填写姓名、邮箱和现有角色，创建一次性邀请。邀请有效期为 7 天，创建时返回的令牌用于生成邀请链接；系统不发送邮件，需要通过可信渠道交给受邀人。受邀人打开 `/#/invite` 并设置密码。待处理邀请可撤销，同租户已有邮箱不会自动合并。
- **改密和锁屏**：登录成员可在账号安全页自助改密，当前租户该成员的其他会话会被撤销。页面在当前标签页 15 分钟没有键盘或指针按下事件时显示锁屏，需用当前本地密码及有效会话解锁；服务端默认 30 分钟空闲超时。该锁屏是客户端界面保护，不是服务端锁定或设备管理策略，也不替代系统锁屏。
- **忘记密码**：`POST /api/auth/password-resets` 只接收 `tenantId` 和 `email`，不接收新密码；无论账号是否存在，成功响应都是 `{ "accepted": true }`。只有该成员存在且有另一名有效的 `access:approve` 成员时才创建申请，同一成员已有待审批申请时不重复创建。审批人在 `GET /api/admin/password-resets` 查看，通过 `POST /api/admin/password-resets/:id/decision` 提交 `decision`、`reason`，批准时还须提交 12 到 256 位的 `password`。审批人不能是被重置成员；批准后撤销该成员会话并写审计，系统不发送邮件。只有一名可审批管理员的组织无法完成此流程。
- **离职交接**：`POST /api/admin/users/:id/offboard` 停用目标成员、撤销其当前租户会话，将未合并客户和未完成任务转给指定的活跃成员；未指定接收人时转给操作者。操作者不能办理自己的离职。
- **验证器恢复**：管理员可重置另一名成员的 TOTP 绑定和恢复码，并撤销该成员当前租户会话。验证器绑定在 principal 上，重置也会影响同一身份的其他关联组织；该操作只撤销目标成员在当前租户的会话。完成身份核验后再操作；管理员不能用此接口重置自己的验证器。

### 部门与成员

在“组织管理 → 部门管理”中，TreeList 展示并管理部门树及成员，OrgChart 展示上下级关系；用户管理页也可选择部门。每名成员至多属于一个部门，也可以未分配。`departments.parent_id` 保存上级；最多 8 级，不能把自己或下级设为上级，只有没有下级且没有成员的部门可删除。

`GET/POST /api/admin/departments` 列出或创建部门，创建时可提交 `parentId`；`PATCH/DELETE /api/admin/departments/:id` 修改或删除；`GET /api/admin/departments/:id/members` 列出直接成员，`:id=none` 表示未分配成员；`PATCH /api/admin/users/:id/department` 分配或移出部门。读取需要 `user:read`，修改需要 `user:update`。部门人数和成员列表只统计直接成员，不包含下级部门。

角色的客户和商机同部门范围只匹配当前部门，不自动包含下级部门；成员未分配部门时按本人负责人范围处理。部门层级不是权限继承机制。有关销售关联对象及导出的授权边界见[销售工作区](../development/SALES.md)。

### 目录同步

SCIM 接口默认关闭：有 `user:update` 权限的管理员可在成员管理中签发租户令牌；数据库只保存令牌哈希。再次签发会替换旧令牌，撤销后停止访问；令牌须按服务端密钥保护，不放入浏览器代码或日志。

当前接口是有限的 SCIM 风格子集：`/api/scim/v2/Users` 支持列表、单条读取、创建和更新，`/api/scim/v2/Groups` 支持列表、创建和更新；不支持完整 SCIM 协议、标准 `Operations` PATCH、筛选分页或用户/组删除。更新使用顶层字段，例如用户的 `displayName`、`userName`、`active`，组的 `displayName`、`members`。同步前应验证身份提供方是否支持此请求格式。

新用户优先使用已有空权限角色；没有空权限角色时使用 `scim-provisioned`，该角色不存在时会以空权限创建。若没有空权限角色且同名角色已经拥有权限，创建用户返回 `409 scim_role_conflict`，不复用或修改该角色；管理员需检查角色配置后再重试。此检查不会更改已有成员的角色。新用户没有本地密码，同邮箱已有成员时返回冲突，不自动合并。组映射为部门，创建的组为顶级部门；同步不设置部门上下级。每个成员只属于一个部门：组更新中的 `members` 会替换该部门的成员集合，并可能把成员从原部门移入该部门。停用同步用户会撤销其当前租户会话。

客户导入导出在存在独立审批人时走 `crm_transfer_requests`，申请人不能自批。

## RBAC 资源范围与独立审批

schema v3 为角色增加 `role_scopes`，并用 `access_requests` 保存角色授权、用户身份变更的独立审批申请。权限点 `access:read` 用于查看申请，`access:approve` 用于审批。用户和角色的 `global`、`restricted`、`deny` 范围由服务端对列表、单条读取和写入执行。旧角色没有范围配置时继续按 `global` 处理。

存在独立审批人时，角色授权/范围及用户角色/重新启用须先预览、提交原因，再由另一名未受影响的审批人处理。服务端在事务内复核申请人、目标和受影响成员的指纹；过期申请不会生效。申请、决定、业务变更和审计同事务提交。界面提供“访问审批”页；演示模式只模拟流程。完整规则、操作步骤与 API 示例见[RBAC 与独立审批](../architecture/RBAC_RESOURCE_APPROVAL.md)。

## 企业账号登录验证器 (TOTP)

schema v4 将验证器绑定到 `principal_id`，同一身份在已关联的组织间切换时共用验证器；不同 principal 即使邮箱相同也不共用。部署前用 `openssl rand -hex 32` 生成 64 位十六进制密钥，作为仅服务端读取的 `ENTERPRISE_TOTP_KEY` 放在受保护的环境配置中。密钥用于 AES-256-GCM 加密每个账号随机生成的验证器密钥。**保留此密钥并与 SQLite 备份分别安全保存**：已有绑定时缺失或错误的密钥会使企业 API 拒绝启动。轮换时可把旧密钥放到 `ENTERPRISE_TOTP_KEY_PREVIOUS`，成功解密后会用新密钥重加密。管理员也可用 `POST /api/admin/users/:id/totp-reset` 清除另一名成员的验证器并撤销其会话。未配置密钥时旧的密码登录仍可用，但“登录验证器”页不能开始绑定。静态 Pages 与 Vercel 前端本身不提供此企业 API。

1. 使用真实租户账号登录，打开左侧**登录验证器**。输入当前密码，开始绑定；用兼容 TOTP 的应用扫描二维码，或输入页面显示的手动密钥。
2. 在 10 分钟内输入应用生成的 6 位码并启用。页面只在这次操作中显示 10 个恢复码；应在离开前保存。绑定密钥不会写入浏览器存储或审计。重新开始绑定会让旧的待确认密钥失效。
3. 下次登录先输入租户 ID、邮箱和密码；服务器确认密码后要求当前 6 位动态码，也可切换为一次性恢复码。启用时使用的动态码不能再用于同一时间窗的登录，等待下一个 30 秒周期即可。
4. 已登录账号可用当前密码和动态码（或恢复码）重新生成恢复码，旧码立即失效；同样的双重验证可停用验证器。若设备和全部恢复码均丢失，应先按组织流程人工核验身份，再由具有 `user:update` 权限的其他管理员为其重置验证器；重置后的影响范围见[账号生命周期](#账号生命周期)。

服务端按 [RFC 6238](https://www.rfc-editor.org/info/rfc6238/) 使用 HMAC-SHA1、30 秒、6 位 TOTP，接受当前时间窗前后各一个时间窗以容纳时钟误差，并持久记录已使用时间窗防止重放。恢复码由随机数生成，数据库只保存哈希且使用后删除；启用或停用时撤销该 principal 的其它组织会话。审计只记录绑定、启用、停用、恢复码更新和恢复登录事件，不记录密码、验证器密钥、动态码或恢复码。服务器及验证器设备应校准时间；TOTP 不抵抗实时钓鱼。

## Provider 契约

`platform/data/provider.ts` 暴露类型化 `DataProvider<Schema>`：list/getOne/create/update/remove。资源定义包含 path、unknown parser、readOnly。REST adapter 通过 JsonClient 接入已有 Axios/Fetch 核心；传递 AbortSignal，列表允许多个消费者请求相同资源而不互相取消。通用 Provider 不依赖 app 或具体业务资源。

`AdministrationProvider` 允许传入自定义 provider。没有传入时，`REACT_APP_USE_MOCK=true` 使用独立演示实例，否则选择 REST adapter；服务失败不会切回演示。可接入 REST、GraphQL 或其它服务，无需改页面。

## 资源 WebSocket 实时失效

Administration Provider 在真实业务会话下申请一次性事件票据，并订阅 `/api/events`；演示 Provider 与注入的自定义 Provider 不建立连接。浏览器通过 HttpOnly Cookie 向 HTTP ticket endpoint 认证；会话令牌不进入 WebSocket URL 或 subprotocol。票据 30 秒有效、仅消费一次，绑定 session/principal/tenant；Origin 复用 API CORS 的精确白名单。

服务端 v1 消息契约包括 tenant-scoped `users`、`roles`、`audit`、`access_requests` 资源失效，不发送记录值、用户 ID 或 tenant ID。创建/更新/删除事务成功后发布主资源和审计资源；订阅/重放均按服务端当前 session、活动组织及对应的 `user:read`/`role:read`/`audit:read`/`access:read` 授权和资源范围过滤。连接 15 秒重新验证会话和角色，注销、停用或组织切换会结束连接。session 当前角色权限更新后，之后的消息立即按新权限过滤。

事件 ID 使用当前进程 epoch 和租户内单调序号。保留最近 1000 条进程事件，票据只用于新建连接，断线重连通过 `lastEventId` 请求有限重放。首次连接、进程重启、游标非法或重放窗口已过期时服务端发 `reset`，客户端使当前身份下所有缓存失效再继续。客户端退避重试并重取票据；超时/状态码 4401 会清理已失效 session。

此方案保证单 API 实例内顺序和断线补偿；进程重启期间事件不会持久化，恢复通过 `reset` 全量失效实现。多实例之间尚无共享日志/发布，不可将多实例部署当作可用的实时一致性方案。若以后要跨实例，需先增加 transactional outbox 或等价持久顺序、去重与租户广播再扩容。

## SQLite 生产恢复验收

现有 CLI 已有迁移、备份 manifest、校验和恢复；新增 `api:db drill` 可用 owner 确认的 RPO/RTO 在目标数据库卷做临时恢复，检查并输出本地恢复预算。命令不会推断生产目标，也不包含主机、网络、密钥和人工恢复时间。没有真实部署库副本和已批准 RPO/RTO 时，生产旧库升级门禁仍未通过。完整输入清单、真实旧库迁移步骤和演练边界见[企业恢复 runbook](../runbooks/ENTERPRISE_RECOVERY.md)。

## REST API

以下接口已由可选企业后端实现，也可作为其它 Provider 的接入契约。关闭 mock 后失败不会退回演示数据；客户端按钮隐藏不能替代服务端授权。

| 方法   | 路径                                    | 权限                                            | 响应                                  |
| ------ | --------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| GET    | /api/admin/users                        | user:read                                       | {items: ManagedUser[], total: number} |
| GET    | /api/admin/users/:id                    | user:read                                       | ManagedUser                           |
| POST   | /api/admin/users                        | user:create                                     | 创建后的 ManagedUser                  |
| PATCH  | /api/admin/users/:id                    | user:update                                     | 更新后的 ManagedUser                  |
| DELETE | /api/admin/users/:id                    | user:delete                                     | 204 或成功 envelope                   |
| GET    | /api/admin/roles                        | role:read；用户编辑的角色选择可提供受限目录权限 | {items: ManagedRole[], total: number} |
| GET    | /api/admin/roles/:id                    | role:read                                       | ManagedRole                           |
| POST   | /api/admin/roles                        | role:create                                     | ManagedRole                           |
| PATCH  | /api/admin/roles/:id                    | role:update                                     | ManagedRole                           |
| DELETE | /api/admin/roles/:id                    | role:delete                                     | 204 或成功 envelope                   |
| GET    | /api/admin/audit                        | audit:read                                      | {items: AuditEntry[], total: number}  |
| GET    | /api/admin/audit/export                 | audit:read                                      | 当前筛选集的 JSON 或 CSV 导出          |
| GET    | /api/admin/access-governance            | access:read 或 user/role:update                 | 独立审批人数量与是否需要审批          |
| POST   | /api/admin/access-requests/preview      | user/role:update 或 crm:update                  | 变更前后、影响摘要与指纹              |
| GET    | /api/admin/access-requests              | access:read                                     | 本租户的申请列表                      |
| GET    | /api/admin/access-requests/:id          | access:read                                     | 申请详情、评论与附件元数据            |
| POST   | /api/admin/access-requests              | user/role:update 或 crm:update                  | 创建待审申请，可指定 workflow         |
| POST   | /api/admin/access-requests/:id/decision | access:approve                                  | 批准或拒绝申请；会签/串行未完成时仍待审 |
| POST   | /api/admin/access-requests/:id/cancel   | 申请人                                          | 撤回待审申请                          |
| POST   | /api/admin/access-requests/:id/comments | access:read                                     | 添加评论                              |
| POST   | /api/admin/access-requests/:id/attachments | access:read                                  | 添加附件元数据                        |
| POST   | /api/admin/access-requests/:id/transfer | access:approve                                  | 转交当前审批人                        |
| GET    | /api/admin/notifications                | 当前成员                                        | 当前成员的站内通知                    |
| POST   | /api/admin/notifications/read-all       | 当前成员                                        | 全部标为已读                          |
| POST   | /api/admin/notifications/:id/read       | 当前成员                                        | 单条标为已读                          |
| DELETE | /api/admin/notifications/:id            | 当前成员                                        | 删除自己的通知                        |

查询参数：page（从 1 开始）、pageSize（1..200）、search、sort、order（asc/desc）。审计列表还接受结构化 filters：`action`、`resource`、`actor`、`outcome`（success/denied）、`requestId`、`from`、`to`。这些条件也可写成 `filters[action]=update`。导出接口使用同一组筛选，`format=json|csv`，最多 5000 条。total 是过滤后的总数，items 是当前页。可使用 `{code:0,data:...}` 或 `{code:200,data:...}` envelope。其它业务 code 失败；列表 total/record 字段在前端再次验证，ID 编码后写入路径。服务端排序应白名单校验字段。

```ts
interface ManagedUser {
  id: string
  name: string
  email: string
  role: string
  status: 'active' | 'disabled'
}
interface ManagedRole {
  id: string
  name: string
  code: string
  permissions: string[]
  scopes?: Partial<Record<'user' | 'role', { mode: 'global' | 'restricted' | 'deny'; ids: string[] }>>
}
interface AuditEntry {
  id: string
  actor: string
  action: string
  resource: string
  recordId: string
  at: string
  requestId?: string | null
  principalId?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  outcome?: string | null
  before?: unknown
  after?: unknown
}
```

真实授权接口仍是 `/api/permissions/current`，不是角色管理列表；服务端根据当前身份返回 permissions/roles/routes。审计应由服务端与事务一起记录，客户端不提供创建、修改或删除接口。

POST/PATCH 用户额外接受 `password?: string`（12..256 字符，仅写入，不属于 ManagedUser 响应）。GET /api/roles 返回当前租户最多 200 个角色，要求 role:read；角色编辑选项仍需要该读取权限。

| 方法   | 路径                      | 行为                                                                              |
| ------ | ------------------------- | --------------------------------------------------------------------------------- |
| POST   | /api/auth/login           | {tenantId,email,password,totpCode? 或 recoveryCode?} → 浏览器会话（HttpOnly Cookie + csrfToken，不含 token）或 {totpRequired:true}；`X-Session-Transport: bearer` 时仍返回 token |
| GET    | /api/auth/session         | Cookie 或 Bearer → {tenantId,user,sessionId,csrfToken,expiresAt}；请求带上仍有效的 `X-CSRF-Token` 时复用该令牌，否则轮换 |
| GET    | /api/auth/sessions        | 当前身份的活跃会话列表                                                            |
| DELETE | /api/auth/sessions/:id    | 吊销指定会话；吊销当前会话时同时清除 Cookie                                       |
| POST   | /api/auth/session/refresh | 续期并轮换会话令牌与 CSRF                                                        |
| GET    | /api/auth/session/tenants | Cookie 或 Bearer → {id,name}[]；仅有效成员组织                                    |
| POST   | /api/auth/session/tenant  | {tenantId} → {tenantId,user,expiresAt}；复用当前会话                              |
| DELETE | /api/auth/session         | 撤销当前会话，204                                                                 |
| GET    | /api/auth/totp            | 当前身份验证器状态和剩余恢复码数量                                                |
| POST   | /api/auth/totp/setup      | {password} → 一次性绑定密钥、otpauth URI、到期时间                                |
| POST   | /api/auth/totp/confirm    | {code} → 启用并仅返回一次恢复码                                                   |
| POST   | /api/auth/totp/recovery   | {password,totpCode? 或 recoveryCode?} → 新恢复码                                  |
| POST   | /api/auth/totp/disable    | {password,totpCode? 或 recoveryCode?} → 停用                                      |
| GET    | /api/permissions/current  | 当前服务端角色生成 UserPermission                                                 |
| GET    | /api/auth/oidc            | `{enabled}`；未配置或生产未显式开启时为 false                                     |
| POST   | /api/auth/oidc/start      | `{tenantId}` → `{authorizationUrl}`；仅已启用时可用                               |
| GET    | /api/auth/oidc/callback   | IdP 回调；已绑定身份签发 Cookie 会话，未绑定返回 `oidc_unbound`                   |
| POST   | /api/auth/oidc/totp       | OIDC 登录后的 TOTP 二次校验                                                       |
| GET    | /api/auth/oidc/bindings   | 当前身份的 OIDC 绑定                                                              |
| POST   | /api/auth/oidc/bind       | `{password,totpCode?}` → `{authorizationUrl}`；需重新认证                         |
| POST   | /api/auth/oidc/unbind     | `{password,totpCode?}` → `{unbound:true}`；无本地密码时拒绝                       |

企业 API 响应设置 Cache-Control:no-store。浏览器把会话令牌放在 HttpOnly Cookie `enterprise_session` 中，`localStorage` 保存 `{ tenantId, expiresAt, user, sessionId }` 等会话元数据，CSRF Token 单独放在 `localStorage` 的 `enterprise_csrf`，以便同一 origin 的多个标签页共用，写请求带 `X-CSRF-Token`。恢复会话时带上当前 CSRF；服务端在令牌仍有效时复用，缺失或失效时才轮换。同源本地代理使用 `SameSite=Lax`，生产前后端跨站时使用 `SameSite=None; Secure`。非浏览器测试可继续用 Bearer，并跳过 CSRF。服务端只相信自己的会话表，默认 30 分钟空闲超时并支持滑动续期。跨标签页/同页换号销毁旧页面、Tab、KeepAlive 和业务缓存。过期自动清理；旧身份请求迟到的 401 不会退出新身份。客户端真实权限 TTL 为 60 秒，窗口重新聚焦强制同步，服务端授权始终逐次校验。资源 WS 通知角色或用户变更时客户端重新获取权限；连接中断时仍由到期、聚焦或下一次请求补偿。

## 扩展业务

组织管理已通过模块契约注册。新增模块先声明自己的 routes、Provider 和资源定义，再加入项目模块清单；无需把业务 Provider 写进公共 Layout。接入步骤见[业务模块装配](../architecture/MODULES.md)。

新增 feature 的 model 定义领域记录与 parser，api 实现 Provider 或领域请求，pages 消费契约。路由注册到项目中，menu/permission/title 放 route-policy；必要时扩展 PermissionCode 的资源类型。为真实契约、取消竞态、权限边界和核心用户流程增加回归。

## 数据缓存与部署限制

管理 Provider 装饰浏览器内存缓存，15 秒 TTL、最多 100 项，以会话实例和资源/查询/ID 隔离；相同查询共享请求，一个消费者取消不会中断其它消费者。成功写入通知列表和相关审计失效，角色修改同时刷新用户及角色目录；手动刷新绕过缓存。缓存不保存失败、旧身份结果或失效后的在途结果，卸载销毁；不使用 localStorage 保存业务记录。本地 SQLite API 提供 WS 资源失效通知，Vercel PostgreSQL API 通过数据库审计游标约每 10 秒轮询失效；尚未提供记录内容的实时订阅、乐观更新或服务端/分布式查询缓存。

SQLite 后端适合单实例、持久卷自托管。生产显式配置 ENTERPRISE_ENABLED=true、持久卷中的 ENTERPRISE_DB_PATH、CORS_ORIGINS；如不部署 MongoDB，显式 TRACKING_STORE=memory（仅埋点会重启丢失）。业务数据库不会因此变成内存。SQLite 不能部署到 Vercel 临时文件系统，本实现检测 VERCEL 后拒绝开启。需要全 Vercel 部署时使用独立 Enterprise API 项目和 Neon PostgreSQL。部署入口仍是 `apps/admin-api-vercel/api/[...path].ts`，实现在 `apps/admin-api/src/bootstrap/vercel.ts`，不复用 SQLite 运行时。

SQLite 生产配置模板为根 `.env.enterprise.production.local.example`，API 镜像与持久卷由 `compose.enterprise.yaml` 管理。包含域名、HTTPS、初始化和只读演示账号的部署命令见[Vercel 与 SQLite 部署](../deployment/VERCEL_SQLITE.md)。PostgreSQL 配置、显式迁移、首个租户和独立 API 项目发布见 [Vercel + Neon 部署](../deployment/VERCEL_NEON_ENTERPRISE.md)。当前文件型 Store 不接受远程数据库 URL；PostgreSQL 使用独立连接层和服务实现。

## SQLite 迁移、备份与恢复

当前 SQLite schema v15、PostgreSQL schema v12 均有版本迁移和校验。SQLite v5 已有平台管理员 principal 表，v6 新增租户隔离的客户、跟进和商机记录，v7 新增助手问答审计表，SQLite v8 与 PostgreSQL v5 新增密码重置申请表，SQLite v9 与 PostgreSQL v6 为会话补齐公开 ID、CSRF 哈希、空闲时间和客户端信息，并为审计补齐 request_id、principal、IP/UA、结果与变更前后快照。SQLite v10 与 PostgreSQL v7 新增 OIDC 身份绑定表和登录状态表；适配器默认关闭，生产 SSO 仍待 ADR 签字。SQLite v11 与 PostgreSQL v8 为访问审批补齐撤回、SLA 过期和站内通知。SQLite v12 与 PostgreSQL v9 为访问审批补齐通用工作流、评论和附件元数据，并允许商机阶段变更走审批。SQLite v13 与 PostgreSQL v10 新增邀请、部门、审计哈希链、归档副本、Webhook 出站、客户电话、联系人、跟进任务、客户关系、导入导出审批和默认关闭的 SCIM 凭据；历史审计行可保持未入链，完整性检查会单独统计。SQLite v14 与 PostgreSQL v11 为部门增加可空的 `parent_id` 和租户内上下级索引。SQLite v15 与 PostgreSQL v12 增加租户隔离的微前端需求与测试任务表。SQLite API 启动时只读校验 migration history、表列/约束、外键、关键索引、触发器定义、数据库完整性及成员关系一致性；发现待迁移数据库会拒绝启动并给出离线迁移命令，避免服务进程无备份地自动改表。PostgreSQL 启动验证已有迁移序列和校验和，但可在通过校验的旧版 schema 上启动，部分新功能在迁移前不可用；应按照 PostgreSQL 部署指南显式执行迁移，不应将启动成功当作 schema 已更新的证明。v1 存量库只接受仓库旧版 EnterpriseStore 对应的冻结 schema 契约，结构不符时在备份和改表前拒绝升级。迁移使用单一 SQLite 事务；现存数据库升级前会用 `VACUUM INTO` 生成迁移前快照，生成 SHA-256 和权限/成员/凭据/会话/审计/验证器/平台授权逻辑指纹 manifest。迁移提交前再次核对指纹。

运维命令从仓库根执行。`--db` 可覆盖 `ENTERPRISE_DB_PATH`；没有传时使用 `.env.development.local` 中的配置或开发默认路径：

```bash
pnpm run api:db status
pnpm run api:db backup /secure/backup/enterprise-before.sqlite
pnpm run api:db verify-backup /secure/backup/enterprise-before.sqlite
pnpm run api:db migrate
pnpm run api:db verify-db /data/enterprise.sqlite
```

`api:bootstrap` 会先运行迁移，再显式创建新租户管理员。备份先写入同目录临时文件，再以独占硬链接发布；备份目标必须不存在，同一路径并发时至多一个任务成功，失败方不会覆盖或删除胜出文件。SQLite 和 manifest 文件按当前主机权限设置为仅当前用户可读。正式迁移前仍要按部署方的 RPO/RTO 把已验证备份复制到独立持久位置，并停止 API；本地运行时会持有数据库锁，迁移/恢复不能与 API 并发执行。

备份校验会执行 SQLite 完整性、schema 契约和外键检查，再比对 SHA-256 与权限/成员/凭据/会话/审计逻辑指纹。恢复前先校验备份；默认恢复会将旧 schema 快照迁移到当前版本，目标已存在时先自动备份目标：

```bash
pnpm run api:db restore /secure/backup/enterprise-before.sqlite
```

回滚到旧应用版本时，可用 `restore <backup> --keep-schema` 原样还原快照，再立即部署与该 schema 兼容的旧应用。该操作会丢弃快照之后的写入；新 schema 不承诺能被旧应用原地打开。必须保留迁移前 artifact、备份和升级窗口的写入处理策略。恢复演练覆盖 v1 快照升级恢复、v2 覆盖恢复及旧 schema 保留恢复；当前仓库没有真实部署旧库文件，因此上线前仍需在真实旧库副本上复演，并由部署方提供 RPO/RTO。

若现存目标库无法通过 schema/数据校验，恢复仍会尝试以 SQLite `VACUUM INTO` 保存 `.pre-restore-unverified` 快照，再替换为已验证备份。该快照仅作故障现场保留，不是可用备份；CLI 会在 `previousSnapshot` 返回 `verified:false` 和校验失败原因。无法安全生成快照时恢复会中止，目标库保持原样。

当前前端仍在单 origin 保存一个活动会话，服务端支持多个独立 session；UI 尚未提供多身份并行工作区。SQLite 仍是单实例方案，没有外部审计归档或横向扩容保证。
