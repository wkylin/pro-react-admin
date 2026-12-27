# 安全问题与部署边界

涉及凭据泄露、越权或可执行远程代码的问题，请使用仓库 GitHub Security 页的私密报告（维护者需启用），或通过维护者公开联系方式私下报告。没有可用私密渠道时，公开 issue 只写问题范围，不附活跃凭据或可利用细节。

请提供受影响版本或 commit、配置、最小复现、影响范围和脱敏日志。维护者确认后协调修复与披露。项目目前不承诺固定安全响应 SLA 或商业支持。

## 真实模式

共享 `.env` 默认开启浏览器演示登录。`admin` 默认走真实租户登录。正式构建设置 `REACT_APP_USE_MOCK=false`，并启用 `server/src/enterprise`、独立 PostgreSQL Enterprise API，或其它真实身份与授权服务。真实模式只请求真实接口。公开 Pages / Vercel 演示构建固定为浏览器演示登录。

企业服务把租户写在会话表里。`X-Tenant-ID` 若出现，必须与当前会话一致。密码用 scrypt。每次请求重新读取数据库会话、用户状态和角色。存在合格的独立审批人时，受保护的权限变更需要另一人审批；没有独立审批人时不强制走该流程，应先配置审批人。业务写入和审计在同一事务提交。平台管理员只能由数据库主机上的运维命令授予。租户删除是可恢复的停用，并撤销该租户会话。

`ENTERPRISE_TOTP_KEY` 只放在 API 进程，用 `openssl rand -hex 32` 生成后妥善保留。已有验证器绑定时，缺失密钥或更换密钥而未提供旧密钥会使 API 拒绝启动；轮换时按企业运维文档配置 `ENTERPRISE_TOTP_KEY_PREVIOUS`。`ENTERPRISE_BOOTSTRAP_*` 只用于首次 `pnpm run api:bootstrap`，完成后从主机环境中移除。

前端菜单和按钮只改善体验。服务端每次请求验证数据库会话。浏览器企业会话令牌保存在 HttpOnly Cookie `enterprise_session` 中；`localStorage` 保存界面恢复用的会话元数据，以及供同源标签页共享的 `enterprise_csrf`。Cookie 写请求必须带 CSRF Token，因此应把它视为安全相关数据，不要输出到日志或分享。同一 origin 只保留一个活动会话。页面空闲锁屏是浏览器界面保护，不替代服务端会话和授权校验。真实模式只接受有效的企业会话。GitHub 演示登录使用 HttpOnly cookie，权限固定为普通演示角色。企业 API 只接受企业会话。

演示审计、角色编辑、页面模板和内存 CRM 的数据留在当前会话，刷新后重置。SQLite 部署在持久卷上，适合单实例。数据库管理员可以绕过审计触发器。多实例使用 PostgreSQL，见 [Vercel + Neon 指南](./docs/deployment/VERCEL_NEON_ENTERPRISE.md)。初始化、账号生命周期和身份边界见 [企业资源](./docs/operations/ENTERPRISE.md)。

## 微前端与助手

Module Federation Remote 在 Host 页执行，必须来自受信任来源。manifest 版本校验核对版本。来源验证靠允许来源和 CSP。不可信应用使用独立 origin 或 iframe。静态模块契约 v2 只覆盖编译期装配，当前没有运行期插件沙箱。

技术底座助手和 Tavily 的密钥只放在 API 进程：`ASSISTANT_API_KEY`、`DEEPSEEK_API_KEY`、`XAI_API_KEY`、`TAVILY_API_KEY`。助手工具只查手册、项目清单和命令说明。`ENTERPRISE_LOCAL_DEMO=true` 只用于本地 showcase，用来打开隔离演示库上的搜索和助手。

## 密钥与发布

服务端 secret、管理 token、私钥、数据库连接串、OAuth client secret、`GITHUB_SESSION_SECRET` 和 `SENTRY_AUTH_TOKEN` 只放在 API 或构建主机。浏览器只获得 `build/client-env.js` 白名单变量。本地凭据文件如 `.env.local`、`.env.development.local` 保持不提交，日志先脱敏。发布前核验依赖、构建、接口授权和回滚资源，见 [部署](./docs/deployment/DEPLOY.md)。

当前身份方案是本地账号、租户成员、RBAC 和 TOTP。管理员可签发一次性邀请，受邀人在公开页设置密码后加入该租户；邀请不发送邮件，也不按邮箱自动合并。SCIM 默认关闭，签发租户令牌后可使用有限的用户和部门同步接口，不按邮箱合并已有账号。同步前须检查自动分配角色的权限，具体边界见[目录同步](./docs/operations/ENTERPRISE.md#目录同步)。它不是完整 SCIM 协议实现，接入前应验证身份提供方的请求格式。客户导入导出在存在独立审批人时需要另一人批准。登录后可自助改密，并撤销其他会话。忘记密码由登录页提交租户和邮箱，另一名管理员审批时设置新密码并撤销该成员会话；申请人不能自行设置密码，接口不返回新密码，系统也不发送邮件。只有一名可审批管理员的组织无法完成这次重置。OIDC 适配器默认关闭；自助注册尚未实现。[OIDC ADR](./docs/decisions/ADR-001-oidc-identity-and-tenant-roles.md) 签字前，生产 SSO 保持关闭。未绑定身份不能登录，也不会按邮箱自动合并。
