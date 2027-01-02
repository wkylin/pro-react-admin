# 技术底座上手与架构手册

这份手册面向第一次接触 Pro React Admin 的使用者。读完后应能判断这套工程是否符合自己的项目，启动对应应用，理解构建、配置和部署方式，并在现有底座上生成一套可继续扩展的工程。

当前仓库版本为 [`7.5.0`](releases/v7.5.0.md)。公开演示见 [https://pro-react-admin.vercel.app](https://pro-react-admin.vercel.app)。更细的专题说明仍以各专项文档为准。命令、端口和环境变量清单见[项目实现参考](reference/PROJECT_REFERENCE.md)。

## 文档用途

这套底座解决的是管理后台从演示到真实业务的工程问题：同一份业务源码可以选择 Vite 或 Webpack，项目由注册表统一解析，业务按模块契约装配，菜单和权限由路由策略维护，企业数据由独立 API 持久化。它提供可运行的参考实现，业务领域模型、身份提供方和运维目标仍由实际项目定义。

建议按下面顺序使用：

1. 先用[按需求选择入口](#1-按需求选择入口)确定该启动哪个应用。
2. 按[十分钟上手](#4-十分钟上手)把本地环境跑起来。
3. 用[架构地图](#3-架构地图)找到该改的目录。
4. 按[基于底座搭建工程](#8-基于底座搭建工程)生成自己的项目并接入业务。
5. 发布前再看[部署路径](#9-部署路径)和[二次开发检查](#10-二次开发检查)。

## 1. 按需求选择入口

| 项目目标                                                 | 使用入口                                            | 说明                                           |
| -------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------- |
| 查看完整界面、图表、编辑器、页面模板和内存 CRM           | `showcase`                                          | 完整展示应用，使用浏览器演示账号               |
| 建设真实租户后台：登录、RBAC、用户角色、审批、审计、销售 | `admin` 与 `admin-api`                              | 精简企业入口，默认走真实租户登录               |
| 从空白工程起步并自行增加业务                             | `pnpm run project:create myApp --preset enterprise` | 生成受保护的租户入口，复用登录、组织管理和审计 |
| 只要公开页面，不需要登录                                 | `project:create` 默认预设，或参考 `project-b`       | 公开空白入口                                   |
| 多个团队独立发布，再由门户组装                           | `shell` 与 `project-a`、`project-b`                 | Module Federation Host / Remote                |
| 只要轻量后台骨架，不需要展示页负担                       | `apps/starter`                                      | 独立 Vite 应用，不进入主注册表                 |
| 开发可复用 UI 组件                                       | `packages/wui-react` 与 Storybook                   | 独立 npm 包 `@w.ui/wui-react`                  |
| 只要企业 API，前端另行实现                               | `admin-api` 或 `admin-api-vercel`                   | SQLite 单实例，或 Neon PostgreSQL              |

两条最容易混淆的路径：

- `showcase` 负责体验完整能力。登录使用浏览器演示账号，例如 `admin@test.com`。
- `admin` 负责真实业务。默认连接本地 SQLite 演示租户 `demo` / `admin@demo.local` / `DemoAdmin123!`。查看浏览器 Mock 时，需要显式设置 `REACT_APP_USE_MOCK=true`。

业务页面模板和内存 CRM 目前只装配在 `showcase`；通知中心同时装配在 `showcase` 与 `admin` 真实模式。`admin` 在真实模式装配组织管理、销售、通知中心和技术底座助手；Mock 模式只装配组织管理。当前行为以 `apps/admin/src/modules.ts` 和 `apps/showcase/src/app/modules/default.ts` 为准。页面模板的学习路径见[业务页面模板](development/PAGE_PATTERNS.md)，企业入口的实际模块见[业务模块装配](architecture/MODULES.md)和[企业资源与数据接入](operations/ENTERPRISE.md)。

## 2. 技术栈

| 层次         | 当前选择                                                          |
| ------------ | ----------------------------------------------------------------- |
| 运行时       | Node.js `>=22.22.2`，pnpm `>=11`                                  |
| 前端         | React 19、Ant Design 6、React Router 7、Zustand 5、TypeScript 6   |
| 构建         | 应用默认 Vite 8；设置 `BUILD_TOOL=webpack` 后使用 Webpack 5       |
| 主应用路由   | Hash Router，地址形如 `/#/signin`                                 |
| starter 路由 | `BrowserRouter`，地址中没有 `#/`                                  |
| 请求         | Axios 与 Fetch 双适配，统一读取 `APP_BASE_URL`                    |
| 权限         | 同构 RBAC；演示在浏览器执行，真实模式由服务端执行                 |
| 企业数据     | 本地或自托管 SQLite schema v15；生产可选 Neon PostgreSQL schema v12 |
| 组件库       | Storybook 10.6；Webpack 开发端口 6006，Vite 开发端口 6008         |
| 质量         | Jest、Playwright、ESLint、类型检查、导入边界、路由契约            |

主应用使用 Hash 路由，静态部署不必为每个页面配置 rewrite。`PUBLIC_URL` 必须与资源挂载路径一致。声明版本见[项目实现参考](reference/PROJECT_REFERENCE.md)，实际安装结果以 lockfile 为准。

## 3. 架构地图

### 目录职责

```text
config/project-registry.json              项目入口、输出目录、Remote
config/route-policy.json                  showcase 菜单、标题、权限
config/route-policy.enterprise.json       admin 菜单、标题、权限

apps/showcase                             完整展示应用
apps/admin                                企业后台
apps/admin-api                            本地或自托管企业 API
apps/admin-api-vercel                     Vercel 与 Neon API
apps/shell、apps/project-a、apps/project-b 微前端 Host / Remote
apps/starter                              轻量脚手架
apps/storybook                            组件文档站

packages/app-shell                        启动、布局、登录页
packages/auth                             RBAC；浏览器会话走 ./browser
packages/data                             DataProvider 与缓存；请求走 ./browser
packages/platform                         路由归一、模块注册表、MFE 桥
packages/theme、packages/i18n             主题与中英文
packages/business-ui                      后台页面控件
packages/wui-react                        可发布 UI 包
server/src/enterprise                     租户、RBAC、SQLite / PostgreSQL、审计
```

更完整的源码职责见[源码职责与扩展入口](development/SRC_DIRECTORY_GUIDE.md)。根目录配置见[根目录文件职责](development/ROOT_DIRECTORY.md)。

### 运行时链路

```text
项目注册表
  -> 构建器选择当前项目入口
  -> app-shell 装配布局、登录和 Store
  -> 模块清单选择 features
  -> route-policy 决定菜单和权限
  -> DataProvider 或 REST 取数
  -> admin-api 或外部 API 执行服务端授权
```

依赖方向固定如下：应用可以装配 features 和公共包；`auth`、`data`、`platform` 的默认导出不依赖 React 页面；`wui-react` 不导入应用源码。`pnpm run check:import-boundaries` 会检查这条边界。请求细节见[请求层](architecture/REQUESTS.md)，身份与导航见[身份、权限与导航](architecture/USER_ROLE_PERMISSION.md)。

### 模块装配

模块契约是编译期 v2，用于静态装配，不是运行期插件市场。模块声明路由、资源、Provider、依赖、能力、宿主版本、数据版本和卸载策略。应用通过清单选择要装入的模块：

| 入口            | 清单文件                                   | 启用模块                          |
| --------------- | ------------------------------------------ | --------------------------------- |
| showcase        | `apps/showcase/src/app/modules/default.ts` | notifications、page-patterns、crm |
| admin 真实模式  | `apps/admin/src/modules.ts`                | administration、sales、notifications、assistant |
| admin Mock 模式 | `apps/admin/src/modules.ts`                | administration                    |

新增业务时，在目标应用的 `features/<领域>/` 编写 `module.ts` 和 `routes.tsx`，再把模块加入该应用清单。Header 通知按钮也由模块插槽决定。完整契约见[业务模块装配](architecture/MODULES.md)。

## 4. 十分钟上手

所有命令都在仓库根目录执行。开发服务不会自动打开浏览器，地址以终端输出为准。

### 准备环境

```bash
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm run project:doctor
```

Node.js 需要 `>=22.22.2`，pnpm 需要 `>=11`。尚未安装 pnpm 时，可执行 `npm install --global pnpm@11`。工作区依赖使用 `pnpm-lock.yaml`，不要混用 npm 或 yarn 安装。

本地配置从模板复制。下面的命令只在文件不存在时复制，不会覆盖已有配置：

```bash
node --input-type=module -e "import fs from 'node:fs'; if (!fs.existsSync('.env.development.local')) fs.copyFileSync('.env.development.local.example', '.env.development.local')"
```

根目录当前没有统一的 `pnpm start`。各应用使用自己的 `dev` 和 `build` 脚本。

### 只看完整演示

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/showcase dev
```

打开终端打印的 `/#/signin`。点击 `admin@test.com` 自动填入当前浏览器生成的演示密码，再完成滑块验证。演示密码每次进入登录页都会重新生成，没有统一固定密码。完整体验企业管理时使用 `admin@test.com`。

| 演示账号            | 角色代码        | 用途                               |
| ------------------- | --------------- | ---------------------------------- |
| `admin@test.com`    | `super_admin`   | 查看全部功能，包括角色、用户、审计 |
| `manager@test.com`  | `admin`         | 查看部分页面及用户操作             |
| `business@test.com` | `business_user` | 业务页面权限演示                   |
| `user@test.com`     | `user`          | 基础页面及无权限场景               |
| `reviewer@test.com` | `reviewer`      | 独立查看和审批访问变更             |

这些账号只用于浏览器演示，不会创建后端用户。

### 查看真实企业后台

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/admin dev
```

登录页可一键填入 `demo` / `admin@demo.local` / `DemoAdmin123!`。这是带 SQLite 持久化和服务端 RBAC 的本地账号。首次启动 API 会创建被 Git 忽略的演示库；重启后数据保留。启动器首次播种只创建默认管理员，其他成员、部门与账号状态取决于本机演示库的操作记录。

### 直接生成自己的企业工程

```bash
pnpm run project:create myApp --preset enterprise
pnpm install
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/myApp dev
```

安全预设默认使用 Vite。首次启动 API 会创建隔离的本地 SQLite 演示租户。创建结果和可修改范围见[多项目与脚手架](development/MULTI_PROJECT.md)。更细的账号、端口和排错说明见[快速上手](development/GETTING_STARTED.md)。

## 5. 启动各个项目

| 项目              | 启动命令                                                             | 默认地址                                | 产物                                   |
| ----------------- | -------------------------------------------------------------------- | --------------------------------------- | -------------------------------------- |
| 企业 API          | `pnpm --filter @pro-react-admin/admin-api dev`                       | `127.0.0.1:5200`                        | 本地 SQLite                            |
| showcase          | `pnpm --filter @pro-react-admin/showcase dev`                        | `http://localhost:8080/#/signin`        | Webpack 为 `dist`，Vite 为 `dist-vite` |
| admin             | `pnpm --filter @pro-react-admin/admin dev`                           | 从 8080 起                              | `dist-enterprise`                      |
| project-a         | `pnpm --filter @pro-react-admin/project-a dev`                       | `http://localhost:8081/#/projectA/requirements` | `dist-projectA`                |
| project-b         | `pnpm --filter @pro-react-admin/project-b dev`                       | `http://localhost:8082/#/projectB/tasks`        | `dist-projectB`                |
| shell             | 先启动两个 Remote，再执行 `pnpm --filter @pro-react-admin/shell dev` | `/#/portal`                             | `dist-shell`，聚合目录为 `dist-vercel` |
| starter           | `pnpm --filter @pro-react-admin/starter dev`                         | `http://localhost:5175`                 | starter 自己的 Vite 产物               |
| Storybook Webpack | `pnpm --filter @pro-react-admin/storybook storybook`                 | `http://localhost:6006`                 | `storybook-static`                     |
| Storybook Vite    | `pnpm --filter @pro-react-admin/storybook storybook:vite`            | `http://localhost:6008`                 | `storybook-static-vite`                |
| 组件库            | `pnpm run build:lib` 或 `pnpm run prepare:lib:release`               | 无应用服务                              | `packages/wui-react/dist`              |

普通开发服务和 Shell 从默认端口开始寻找可用端口。8080 被占用时会顺延。Shell 会跳过 Remote 登记的 8081 和 8082。

微前端需要三个终端：

```bash
pnpm exec cross-env MFE_ROLE=remote pnpm --filter @pro-react-admin/project-a dev
pnpm exec cross-env MFE_ROLE=remote pnpm --filter @pro-react-admin/project-b dev
pnpm --filter @pro-react-admin/shell dev
```

`project-a` 是研发需求中心，`project-b` 是测试质量中心；二者可独立运行，或由 Shell 加载到公共底座中。默认演示模式无需登录，需求和测试数据保存在当前浏览器的同源空间；真实模式需企业 API 和有效会话。在线入口见[在线体验](../README.md#在线体验)，微前端协议和部署见[Module Federation 开发与部署](deployment/MFE_DEPLOYMENT.md)。

只预览前端、且不需要埋点或 GitHub 演示登录时，可以只启动 showcase。企业真实登录、用户角色和销售数据必须同时启动 `admin-api`。starter 的说明见 [apps/starter/README.md](../apps/starter/README.md)。Storybook 的双构建说明见 [Storybook 本地预览与部署](development/STORYBOOK.md)。

Windows 环境如需给命令加环境变量，可使用已安装的 `cross-env`，例如：

```bash
pnpm exec cross-env PROJECT=admin pnpm run serve:dist
```

## 6. 多构建方式

同一份应用源码支持 Vite 和 Webpack。开发默认使用 Vite；发布脚本仍可能按目标选择构建器，切换时需要核对产物目录。两套构建器共用项目注册表、源码入口和浏览器变量白名单。

```bash
pnpm --filter @pro-react-admin/showcase dev
pnpm exec cross-env BUILD_TOOL=webpack pnpm --filter @pro-react-admin/showcase dev

pnpm --filter @pro-react-admin/showcase build
pnpm exec cross-env BUILD_TOOL=webpack pnpm --filter @pro-react-admin/showcase build -- --stats

pnpm --filter @pro-react-admin/admin build
pnpm exec cross-env BUILD_TOOL=webpack pnpm --filter @pro-react-admin/admin build -- --stats

pnpm run build:mf:vercel
pnpm exec cross-env BUILD_TOOL=vite pnpm run build:mf:vercel

pnpm exec cross-env PAGES_TARGET=all pnpm run build:pages

pnpm run build:lib
pnpm run build:lib:vite
```

| 构建器  | showcase 产物 | 其它注册项目产物                                                  |
| ------- | ------------- | ----------------------------------------------------------------- |
| Webpack | `dist`        | `dist-enterprise`、`dist-projectA`、`dist-projectB`、`dist-shell` |
| Vite    | `dist-vite`   | `dist-vite-<项目名>`                                              |

预览命令：

```bash
pnpm run serve:dist
pnpm exec cross-env PROJECT=admin pnpm run serve:dist
pnpm run preview:vite
pnpm exec serve -s dist-vercel -l 5080
```

`serve:dist` 默认预览 `dist`，端口 5000。`preview:vite` 预览 Vite 产物，端口 5174。`PROJECT` 只选择预览目录，不会重新构建。静态预览没有开发 API 代理。`build:mf:vercel` 只构建并组装微前端文件，不会部署到 Vercel。

浏览器业务代码统一通过 `getEnv`、`getEnvBool`、`getEnvNumber` 读取配置，不直接选择 Webpack 的 `process.env` 或 Vite 的 `import.meta.env`。新增浏览器变量必须先加入 `build/client-env.js` 白名单。密钥、Sentry token 和管理 token 不能进入浏览器。构建细节见[应用构建](development/BUILD.md)。

## 7. 可插拔配置

### 项目注册

`config/project-registry.json` 登记源码根、入口、路由和输出目录。`admin` 额外标记 `authentication: "enterprise"`。Remote 的开发端口、生产路径和覆盖变量也在这里。开发、构建、预览、清理和部署共用这份注册表。

```bash
pnpm run project:list
pnpm run project:doctor
node scripts/project-command.mjs build admin --dry-run
```

`starter`、`storybook`、`admin-api` 和 `admin-api-vercel` 属于工作区成员，但不在这份主注册表中。

### 路由、菜单与权限

页面结构写在路由模块中。标题、翻译键、菜单位置、排序、图标和权限写在：

- showcase：`config/route-policy.json`
- admin：`config/route-policy.enterprise.json`

前端隐藏菜单只改善体验。真实授权在服务端执行。修改后运行 `pnpm run check:route-contract`。权限规则见[身份、权限与导航](architecture/USER_ROLE_PERMISSION.md)，审批规则见[RBAC 与独立审批](architecture/RBAC_RESOURCE_APPROVAL.md)。

### 身份与数据开关

| 变量                                                     | 作用                                                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `REACT_APP_USE_MOCK=true`                                | 启用浏览器演示登录和内存数据                                                                                      |
| `REACT_APP_USE_MOCK=false`                               | 使用真实租户登录，失败后不会降级为 Mock                                                                           |
| `APP_BASE_URL`                                           | 为空表示同源代理；外部 API 填写完整地址                                                                           |
| `REACT_APP_PUBLIC_TAVILY_ORIGIN`                         | 可选的访客搜索 API HTTPS origin，只用于已启用的线上展示站访客搜索                                                 |
| `ENTERPRISE_ENABLED`                                     | 打开企业租户与 RBAC 服务                                                                                          |
| `ENTERPRISE_LOCAL_DEMO=true`                             | 仅用于本地 showcase：保留演示登录，同时打开隔离企业 API，供 Tavily 搜索和技术底座助手使用                         |
| `TAVILY_DEMO_ENABLED=true`                               | 仅 API 服务端启用限额的 Vercel 访客搜索；密钥仍只保留在 API 服务端                                                |
| `ASSISTANT_API_KEY`、`DEEPSEEK_API_KEY` 或 `XAI_API_KEY` | 仅 API 进程使用的助手模型密钥，不进入浏览器白名单。自定义地址时同时设置 `ASSISTANT_BASE_URL` 与 `ASSISTANT_MODEL` |
| `BUILD_TOOL`                                             | 选择 `vite` 或 `webpack`                                                                                          |
| `PUBLIC_URL`                                             | 静态资源基路径                                                                                                    |
| `MFE_ROLE`                                               | 选择 `host` 或 `remote`                                                                                           |
| `MFE_PROJECTA_URL`、`MFE_PROJECTB_URL`                   | 覆盖 Remote 地址                                                                                                  |

配置优先级为：进程环境变量，然后 `.env.<mode>.local`，然后 `.env.<mode>`，然后 `.env.local`，最后 `.env`。修改浏览器变量后必须重启开发服务或重新构建。生产构建读取 `.env.production.local`，不读取开发文件。浏览器白名单见[项目实现参考](reference/PROJECT_REFERENCE.md)。

### 自建真实租户

先在 `.env.development.local` 中写入：

```dotenv
REACT_APP_USE_MOCK=false
APP_BASE_URL=
ENTERPRISE_ENABLED=true
ENTERPRISE_BOOTSTRAP_TENANT=acme
ENTERPRISE_BOOTSTRAP_TENANT_NAME=Acme
ENTERPRISE_BOOTSTRAP_NAME=Administrator
ENTERPRISE_BOOTSTRAP_EMAIL=admin@example.com
ENTERPRISE_BOOTSTRAP_PASSWORD="换成你自己的12至256字符密码"
ENTERPRISE_TOTP_KEY=<openssl rand -hex 32 的输出>
```

然后执行：

```bash
pnpm run api:bootstrap
```

看到 `Tenant provisioned` 后，删除五项 `ENTERPRISE_BOOTSTRAP_*`，再分别启动 API 和 admin。初始化每个租户只执行一次。自建库默认路径是 `api/data/enterprise.sqlite`。平台管理员授权、TOTP 和迁移说明见[企业资源与数据接入](operations/ENTERPRISE.md)。

## 8. 基于底座搭建工程

推荐按下面的顺序落地：

1. 执行 `pnpm run project:create <name> --preset enterprise`，生成受保护入口。
2. 启动 `admin-api` 和新项目，使用本地演示租户登录。
3. 以生成项目中的 `modules.ts` 和 `routers/index.tsx` 为入口，增删业务模块。
4. 参考 `apps/admin/src/features/administration/` 和 `apps/admin/src/features/sales/`。
5. 先在 showcase 打开 `/#/patterns/requests` 学习页面模式，再复制到自己的 `features/<业务名>/`。演示模块继续只承担学习用途。
6. 把菜单和权限写入对应的 route-policy。
7. 真实数据通过 DataProvider、服务端校验和租户隔离接入。

新增一个业务模块时，至少完成这些文件和登记：

```text
features/orders/module.ts       声明契约 v2
features/orders/routes.tsx      懒加载页面
features/orders/model/          领域类型、parser、Provider
应用 modules.ts                 把模块加入清单
route-policy 文件               登记路径、菜单、权限
服务端 API                      租户范围、校验、审计
```

脚手架的其它用法：

```bash
pnpm run project:create customer --dry-run
pnpm run project:create customer
pnpm run project:create billing --remote --port 8083
```

`--dry-run` 只展示计划，不写文件。默认预设生成公开空白入口。`--preset enterprise` 可与 `--remote` 合用，并可用 `--with-assistant` 装配助手。生成后先执行 `pnpm install`，再运行：

```bash
pnpm run check:project-registry
pnpm run check:project-contracts
pnpm run check:deployment-contracts
pnpm run check:aliases
pnpm run generate:docs
```

如果只需要轻量骨架，可以先启动 starter：

```bash
pnpm --filter @pro-react-admin/starter dev
pnpm --filter @pro-react-admin/starter typecheck
pnpm --filter @pro-react-admin/starter build
```

starter 提供 Admin、Editor、Viewer 角色切换，适合先验证菜单和按钮守卫，再决定是否迁到完整企业入口。销售工作区的业务流程见[企业销售工作区](development/SALES.md)。

## 9. 部署路径

静态前端和企业 API 分开部署。只发布页面不会自动带上 SQLite API。应按项目构建一次，在同一份产物上测试，再上传或组合。

| 目标                        | 做法                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| 公开演示                    | GitHub Pages 使用 `pnpm run build:pages`，产物为 `dist-combined`                                |
| 默认后台与 GitHub 演示登录  | Vercel 项目的 Build Command 使用 `node scripts/build-vercel-default.mjs`，输出目录为 `dist`     |
| 企业前端                    | 构建 `admin`，再用 `APP_BASE_URL` 或同源反向代理连接外部 API                                    |
| 企业 API，单机部署          | 使用 `deploy/enterprise/Dockerfile` 与 `compose.enterprise.yaml`，SQLite 放在持久卷             |
| 企业 API，无服务器部署      | 独立 Vercel 项目，Root Directory 为 `apps/admin-api-vercel`，数据库使用 Neon                    |
| 自有 Nginx 或 Docker 静态站 | 先完成构建，再执行 `docker build -f deploy/Dockerfile --build-arg ARTIFACT_DIR=dist-enterprise` |
| 微前端                      | `pnpm run build:mf:vercel` 组装 `dist-vercel`；Host 位于根目录，Remote 位于子目录               |
| Storybook                   | 可部署到 Pages 的 `/storybook/`，或独立 Vercel 项目                                             |
| 组件库                      | 先执行 `pnpm run prepare:lib:release`，再按发布指南发布 `@w.ui/wui-react`                       |

Hash 路由不需要按页面配置 rewrite，但子目录部署必须使用对应的 `PUBLIC_URL` 重新构建。SQLite 不适合 Vercel 临时文件系统；真实登录需要持久主机或 Neon。第一次发布可按[GitHub Pages 与 Vercel 部署实操](deployment/PAGES_VERCEL_GUIDE.md)完成。平台细节分别见[部署与产物](deployment/DEPLOY.md)、[Vercel 与 SQLite](deployment/VERCEL_SQLITE.md)和[Vercel + Neon](deployment/VERCEL_NEON_ENTERPRISE.md)。

## 10. 二次开发检查

修改业务后，至少运行：

```bash
pnpm run typecheck
pnpm run check:import-boundaries
pnpm run check:route-contract
pnpm run check:i18n
pnpm run test:coverage
pnpm run test:api
```

发布前再运行完整门禁 `pnpm run ci:quality`。端到端测试需要先构建对应产物：

```bash
pnpm --filter @pro-react-admin/showcase build
pnpm run test:e2e:vite

pnpm exec cross-env BUILD_TOOL=webpack REACT_APP_USE_MOCK=false pnpm --filter @pro-react-admin/admin build -- --stats
pnpm run test:e2e:enterprise:api
```

报告位于 `tests/reports/`。质量门禁的完整说明见[质量门禁](development/QUALITY.md)。修改配置或公开组件后，运行 `pnpm run generate:docs`，再运行 `pnpm run check:docs`。

## 11. 当前边界

选型时需要同时看到已经具备的能力和尚未覆盖的部分：

- 模块采用编译期静态装配。当前没有运行期下载第三方插件，也没有插件沙箱。
- 当前身份方案是本地账号、租户成员、RBAC 和 TOTP。浏览器会话使用 HttpOnly Cookie 与 CSRF：会话令牌不进入 `localStorage`，CSRF 令牌为跨标签页共享而单独存储。管理员可签发一次性邀请，受邀人设置密码后加入租户；系统不发送邮件，也不按邮箱自动关联。客户导入导出在有独立审批人时需要另一人批准；客户关系、导出和敏感字段搜索的权限边界见[企业销售模块](development/SALES.md)。部门按上下级管理，成员归属一个部门。SCIM 默认关闭，当前只支持部分用户和组同步，用户创建时的角色选择限制见[企业资源](operations/ENTERPRISE.md)。OIDC 适配器默认关闭，ADR 签字前生产 SSO 保持关闭。
- SQLite 面向单实例。进程内 WebSocket 不能作为多实例一致性保证。
- 页面模板和内存 CRM 只存在于 showcase，数据保存在模块内存中，刷新后重置。
- 浏览器 Mock 中的角色编辑不会改变固定测试账号的登录权限。
- 同一浏览器、同一 origin 只有一个活动登录身份。
- Module Federation 不提供权限或样式隔离。不可信子应用需要独立 origin。
- 部分历史展示页仍是遗留 JavaScript，严格类型和中英文覆盖尚未铺满。

更完整的能力表见[技术架构](architecture/ARCHITECTURE.md#当前能力与边界)。OIDC 相关待确认事项见[架构决策](decisions/ADR-001-oidc-identity-and-tenant-roles.md)。

## 12. 继续阅读

| 下一步要做的事             | 阅读文档                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------- |
| 判断是否适合自己的后台     | [工程导览](architecture/ENGINEERING_OVERVIEW.md)                                    |
| 逐步启动所有场景           | [快速上手](development/GETTING_STARTED.md)                                          |
| 查看目录和扩展入口         | [源码职责与扩展入口](development/SRC_DIRECTORY_GUIDE.md)                            |
| 增加业务模块               | [业务模块装配](architecture/MODULES.md)                                             |
| 增加菜单和权限             | [身份、权限与导航](architecture/USER_ROLE_PERMISSION.md)                            |
| 新建独立项目               | [多项目与脚手架](development/MULTI_PROJECT.md)                                      |
| 选择 Vite 或 Webpack       | [应用构建](development/BUILD.md)                                                    |
| 接入真实租户数据           | [企业资源与数据接入](operations/ENTERPRISE.md)                                      |
| 建设销售客户与商机         | [企业销售工作区](development/SALES.md)                                              |
| 完成第一次发布             | [GitHub Pages 与 Vercel 部署实操](deployment/PAGES_VERCEL_GUIDE.md)                 |
| 查询命令、端口和白名单     | [项目实现参考](reference/PROJECT_REFERENCE.md)                                      |
| 在项目里直接问手册问题     | 登录后打开 Header 助手或 `/#/assistant`；接口是 `POST /api/ai/assistant/chat`       |
