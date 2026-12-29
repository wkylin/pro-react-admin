# Pro React Admin

[简体中文](./README.md) · [English](./README.en.md)

**可插拔的企业 React 后台底座。** 同一份源码可选 Vite 或 Webpack；业务按模块契约装配；企业数据由独立 API 做租户隔离、服务端授权和事务审计。

**[免登录访问预览 →](https://pro-react-admin.vercel.app/#/preview/access)** · **[完整演示](https://pro-react-admin.vercel.app)** · **[微前端工作台](https://wkylin.github.io/pro-react-admin/mfe/#/portal)** · **[企业入口](https://pro-react-admin-enterprise.vercel.app/#/signin)** · **[技术底座手册](./docs/FOUNDATION.md)** · **[Storybook](https://wkylin.github.io/pro-react-admin/storybook/)**

当前是可运行的参考实现，公开预览使用虚构数据。生产身份、数据库和 RPO/RTO 由部署方提供。

![桌面工作台：业务概览、导航与常用操作](./docs/media/workspace-overview.png)

## 在线体验

| 系统 | 访问地址 | 说明 |
| --- | --- | --- |
| 完整展示后台 | [Vercel 演示](https://pro-react-admin.vercel.app/#/signin) · [免登录权限预览](https://pro-react-admin.vercel.app/#/preview/access) | 图表、页面模板和演示功能；可在登录页选择演示账号。 |
| 微前端 Shell | [应用门户](https://wkylin.github.io/pro-react-admin/mfe/#/portal) · [架构地图](https://wkylin.github.io/pro-react-admin/mfe/#/architecture) · [通信记录](https://wkylin.github.io/pro-react-admin/mfe/#/communications) | Shell 保留公共导航，按需在内容区加载 A、B。 |
| 研发需求中心 A | [在 Shell 中打开](https://wkylin.github.io/pro-react-admin/mfe/#/projectA/requirements) · [独立打开](https://wkylin.github.io/pro-react-admin/projects/projectA/#/projectA/requirements) | 需求列表、新建、详情及交给测试。 |
| 测试质量中心 B | [在 Shell 中打开](https://wkylin.github.io/pro-react-admin/mfe/#/projectB/tasks) · [独立打开](https://wkylin.github.io/pro-react-admin/projects/projectB/#/projectB/tasks) | 测试任务及结果，可切换中英文。 |
| 企业工作区 | [真实企业入口](https://pro-react-admin-enterprise.vercel.app/#/signin) · [静态企业演示](https://wkylin.github.io/pro-react-admin/enterprise/#/signin) | 真实入口需要企业账号和可用的企业 API；静态入口使用模拟数据。 |
| 组件与入口索引 | [Storybook](https://wkylin.github.io/pro-react-admin/storybook/) · [所有预览入口](https://wkylin.github.io/pro-react-admin/portal.html) | 浏览组件示例，或查看 Pages 本次实际发布的入口。 |

GitHub Pages 的 Shell、A 和 B 使用浏览器演示数据，可在当前浏览器中创建需求和测试任务，不写企业数据库。相同 origin 的页面可以共享这份演示数据；不同域名或浏览器的数据不会自动共享。真实跨域协作需配置企业 API，见[微前端开发与部署](./docs/deployment/MFE_DEPLOYMENT.md)。静态预览的具体内容以 [Pages 部署清单](https://wkylin.github.io/pro-react-admin/deployment.json)为准。

截至 2026-12-27，企业 API 的 Production 配置所指数据库迁移版本为 PostgreSQL v5；当前代码的目标版本为 v12。API 健康检查通过不代表真实登录和写入已就绪：Cookie 会话依赖 v6 及以上结构，升级前请使用静态企业演示。生产库升级须先完成备份、隔离演练及恢复准备，见 [Neon 部署指南](./docs/deployment/VERCEL_NEON_ENTERPRISE.md)。

Vercel 也有分别部署的入口：[Shell](https://pro-react-admin-shell.vercel.app/#/portal)、[Project A](https://pro-react-admin-projecta.vercel.app/#/projectA/requirements)、[Project B](https://pro-react-admin-projectb.vercel.app/#/projectB/tasks)。不同域名的浏览器数据和语言偏好各自保存；数据模式以各站点的实际部署配置为准。

## 特点

| | 这套底座做什么 |
| --- | --- |
| 控制面 | 会话绑定租户。存在独立审批人时，受保护的权限变更需要另一人审批。业务写入和审计在同一事务。前端藏菜单不能代替服务端授权。 |
| 装配 | `config/project-registry.json` 管入口和产物。模块契约 v2 管路由、资源和 Provider。`route-policy` 管标题、菜单和权限。 |
| 交付 | 21 个 workspace 项目。应用默认 Vite 8，`BUILD_TOOL=webpack` 切到 Webpack 5。`ci:quality` 串联 19 项检查，含导入边界、路由契约和助手知识包。 |
| 数据 | 单实例 SQLite，或独立 Vercel API + Neon PostgreSQL。页面模板和内存 CRM 只留在当前会话，不写企业库。 |

React 19、Ant Design 6、React Router 7、Zustand 5、TypeScript 6。要求 Node.js `>=22.22.2`、pnpm `>=11`。仓库版本 [`7.2.0`](docs/releases/v7.2.0.md)。当前工作区有 109 个根脚本、236 个测试/规格文件。

## 选哪个入口

| 目标 | 入口 | 数据 |
| --- | --- | --- |
| 看完整界面、图表、编辑器、页面模板、内存 CRM | `showcase` | 浏览器演示账号，密码每次由当前浏览器生成 |
| 真实租户：用户、角色、审批、审计、销售、技术底座助手 | `admin` + `admin-api` | 本地 SQLite 演示租户；Mock 模式只保留组织管理 |
| 从空白工程起步 | `pnpm run project:create myApp --preset enterprise` | 复用登录、组织管理和审计 |
| 多团队独立发布，再由门户组装 | `shell`、`project-a`、`project-b` | Module Federation，Remote 固定 8081 / 8082 |
| 只要轻量骨架 | `apps/starter` | 独立 Vite 应用，不进主注册表 |
| 复用 UI | `@w.ui/wui-react` | [组件包用法](./NPM_README.md)，应用本身保持 private |

技术底座助手在 `admin` 真实模式和 `showcase` 中都有页面。模型密钥只放在 API 进程，不进入 `REACT_APP_*`。

企业入口提供邀请、部门层级与成员管理、自助改密、审批、审计及持久化销售。SCIM 与 OIDC 默认关闭；SCIM 当前为有限子集。销售关联资源、导出和敏感字段搜索的权限限制见[企业销售工作区](./docs/development/SALES.md)，启用目录同步前请阅读[企业资源指南](./docs/operations/ENTERPRISE.md)。

## 十分钟跑起来

```bash
git clone https://github.com/wkylin/pro-react-admin.git
cd pro-react-admin
pnpm install --frozen-lockfile
```

看完整演示，两个终端：

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/showcase dev
```

打开终端打印的 `/#/signin`，点 `admin@test.com` 填入当前浏览器生成的密码。没有统一固定密码。

跑企业控制面，两个终端：

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/admin dev
```

首次启动创建隔离演示租户 `demo` / `admin@demo.local` / `DemoAdmin123!`，登录页可一键填入，重启后数据仍在。Web 从 8080 起，API 从 5200 起；端口被占用时以终端输出为准。

生成自己的企业入口：`pnpm run project:create myApp --preset enterprise`，再分别启动 `admin-api` 和 `@pro-react-admin/myApp`。

## 当前边界

- OIDC 适配器默认关闭，生产 SSO 仍待 ADR 签字。没有自助注册。管理员可签发一次性邀请，受邀人自行设置密码；系统不发送邮件。忘记密码需由另一名管理员审批并设置新密码。
- SQLite 只适合单实例。多实例用 PostgreSQL，并由部署方完成备份、恢复和 RPO/RTO。
- 公开 Pages / Vercel 演示使用虚构数据；部分操作只保存在浏览器中，不是交付环境。

命令、账号、构建和部署见[快速上手](./docs/development/GETTING_STARTED.md)、[企业资源](./docs/operations/ENTERPRISE.md)、[部署](./docs/deployment/DEPLOY.md)和[文档索引](./docs/README.md)。贡献与安全见 [CONTRIBUTING.md](./CONTRIBUTING.md)、[SECURITY.md](./SECURITY.md)。许可证 [MIT](./LICENSE)。
