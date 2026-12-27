# 项目文档

Pro React Admin 是一个 React 管理应用工作区：同一份业务源码可选择 Webpack 或 Vite 构建，包含默认展示应用、精简企业入口、独立项目、微前端示例和 UI 组件包。它提供可运行的演示，也保留了接入真实业务时必须处理的身份、数据和部署边界。第一次接触这套底座时，先看[技术底座上手与架构手册](FOUNDATION.md)，再按下面的路径深入。

## 1. 选型：确认能力与边界

[工程导览](architecture/ENGINEERING_OVERVIEW.md)把项目、模块、构建、测试和部署连成一条链，并标出各项能力的源码与验证入口。[技术架构](architecture/ARCHITECTURE.md#当前能力与边界)列出已实现行为和仍需建设的部分。showcase 提供完整界面和内存业务页面模板；Enterprise 入口提供真实租户管理与持久化销售模块。企业 API 可用单实例 SQLite 持久卷自托管，或用[独立 Vercel API + Neon PostgreSQL](deployment/VERCEL_NEON_ENTERPRISE.md)部署；本地默认 SQLite 演示库与这两种生产路径的验收边界不同。[企业资源与数据接入](operations/ENTERPRISE.md)说明演示数据和持久化业务数据的区别。

## 2. 上手：先运行一个应用

[快速上手](development/GETTING_STARTED.md)给出 Node/pnpm 版本、环境文件、演示账号及默认应用、企业项目、微前端的启动步骤。最短路径是在仓库根目录安装依赖，然后选择一个构建器：

```bash
pnpm install --frozen-lockfile
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/showcase dev
```

分别启动本地 API 与展示前端；浏览器地址以终端输出为准。只启动前端、接入真实租户、使用 GitHub 演示登录等场景，请按[快速上手](development/GETTING_STARTED.md#默认应用)配置。本机 `*.local` 密钥和换机打包见[本机配置备份与换机](development/LOCAL_ENV_BACKUP.md)。

## 3. 开发：找到业务扩展点

先用[业务页面模板](development/PAGE_PATTERNS.md)走通查询表格、表单、详情和结果；需要一组有关联的业务记录时，用 [CRM 演示](development/CRM_DEMO.md)完成客户、跟进与商机赢单流程。再按[源码职责与扩展入口](development/SRC_DIRECTORY_GUIDE.md)定位 `apps/`、`packages/`、`features` 和 API 宿主。新增业务看[业务模块](architecture/MODULES.md)与[路由、菜单和授权](architecture/USER_ROLE_PERMISSION.md)；跨项目复用或新建独立项目看[多项目与脚手架](development/MULTI_PROJECT.md)。组件开发看[Storybook](development/STORYBOOK.md)和[组件目录](components/COMPONENT_CATALOG.md)。项目、环境变量、路由和命令的当前清单见[生成参考](reference/PROJECT_REFERENCE.md)。

[个人资料页](development/PROFILE.md)展示当前账号，支持保存在当前浏览器的展示资料和实际生效的主题、语言与密度设置；文档说明它们与登录身份、服务端资料的边界。

[联系与反馈页](development/CONTACT.md)整理项目邮箱、GitHub Issues 与项目指南，保留 Web3Forms 留言发送，并说明公开表单配置、草稿、发送结果和无真实留言的验证方式。

[Tavily Playground](development/TAVILY_PLAYGROUND.md)支持搜索调参、带来源的联网回答、响应检查与请求代码，说明真实企业会话和原聊天/提示词工具的使用边界。

[对话与提示词](development/AI_TOOLS.md)说明日常对话、模板编辑、提示词应用、调试抽屉和按账号保存的使用流程。

[聊天室](development/CHAT_ROOM.md)使用已集成的 Chat Platform 房间与实时消息能力，提供独立对话工作区，并说明历史、草稿、连接生命周期及与加密实验室的区别。

## 4. 测试：验证功能和工程契约

[质量门禁](development/QUALITY.md)解释单元测试、API 测试、Playwright 场景、类型与依赖边界检查，以及 CI 对应的报告。常用入口：

```bash
pnpm run test:coverage
pnpm run test:api
pnpm run test:tooling
pnpm run test:report
```

E2E 需要先构建对应应用，再运行 `pnpm run test:e2e` 或 `pnpm run test:e2e:vite`。Jest 覆盖率和各场景 Playwright 报告保存在被 Git 忽略的 `tests/reports/`；报告不会把浏览器测试计入 Jest 覆盖率。

## 5. 构建与部署：验证将要发布的产物

[应用构建](development/BUILD.md)说明 Webpack/Vite 配置、共享环境变量、统计图和 Sentry source map 上传。第一次发布可从[GitHub Pages 与 Vercel 部署实操](deployment/PAGES_VERCEL_GUIDE.md)开始；选择平台后阅读[部署与产物](deployment/DEPLOY.md)，再按目标使用[GitHub Pages](deployment/GITHUB_DEPLOYMENT.md)、[Vercel GitHub 登录](deployment/VERCEL_GITHUB_LOGIN.md)、[微前端部署](deployment/MFE_DEPLOYMENT.md)或[手动部署](deployment/MANUAL_DEPLOYMENT.md)。企业 API 的 SQLite 持久化和恢复要求见[Vercel 与 SQLite](deployment/VERCEL_SQLITE.md)及[恢复 runbook](runbooks/ENTERPRISE_RECOVERY.md)；独立 PostgreSQL 路径见[Vercel + Neon](deployment/VERCEL_NEON_ENTERPRISE.md)及其[恢复 runbook](runbooks/VERCEL_NEON_RECOVERY.md)。

静态页面发布不会自动部署企业 API；项目应先针对目标构建、测试同一份产物，再上传或组合。构建分析报告写入 `artifacts/build/`，不随应用部署。

## 6. 深入架构：理解运行时行为

从[技术架构](architecture/ARCHITECTURE.md)阅读依赖方向和项目边界，再看[工作区最优拆分规划](architecture/WORKSPACE_SPLIT_PLAN.md)、[运行时链路与信任边界](architecture/ARCHITECTURE_RUNTIME.md)、[请求层](architecture/REQUESTS.md)、[安全通信实验室](architecture/SECURE_COMMUNICATION.md)、[用户角色权限](architecture/USER_ROLE_PERMISSION.md)、[RBAC 与独立审批](architecture/RBAC_RESOURCE_APPROVAL.md)、[企业账号登录验证器](operations/ENTERPRISE.md#企业账号登录验证器-totp)和[可观测性](operations/OBSERVABILITY.md)。仓库顶层配置的用途见[根目录文件职责](development/ROOT_DIRECTORY.md)；组件包发布见[组件库发布指南](deployment/LIBRARY_PUBLISH_GUIDE.md)。[架构决策](decisions/ADR-001-oidc-identity-and-tenant-roles.md)仍有待确认事项，[历史发布记录](releases/v5.1.0.md)不作为当前配置依据。

## 维护约定

修改配置或公开组件后运行 `pnpm run generate:docs`，再运行 `pnpm run check:docs` 和 `pnpm run check:component-catalog`。文档校验检查本地链接、标题锚点与命令名；行为是否与代码一致仍须结合构建和测试结果核对。历史发布记录保留当时语义，不作为当前配置依据。
