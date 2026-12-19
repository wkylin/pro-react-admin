# 可插拔应用、公共组件与命名规范设计

日期：2026-12-19

## 意图

把根项目里的公共组件、可发布组件库和 Storybook 拆出去，让 `apps/` 下每个应用都能单独安装、启动和构建。应用通过共享包接入壳层和公共组件。一个组件被两个及以上应用使用时，进入公共组件层。每个应用可以保留自己的特殊组件，但优先使用公共组件。

同时规范命名。当前 `apps/api` 和 `apps/enterprise-api` 看不出各自职责：前者是后台 API 宿主，后者是同一套 API 的 Vercel 部署入口。根目录还有 `api/`、`server/`，名字互相打架。

## 目标

- 每个前端和后端应用有自己的 `package.json` 依赖、脚本、类型检查和构建入口。
- 共享启动壳、布局、主题接入进入 `@pro-react-admin/app-shell`。
- 可发布通用 UI 继续由 `@w.ui/wui-react` 提供，已发布包名和子路径保持不变。
- 跨应用后台页面控件进入 `@pro-react-admin/business-ui`。
- Storybook 进入 `apps/docs`，预览公共组件，不再注入根项目业务 store。
- 应用目录、包名、脚本名能直接看出产品职责。
- 租户鉴权、审计事务和 API 契约保持不变。
- 保留旧端口、Remote 名称和环境变量。
- 不保留 `apps/api`、`apps/enterprise-api` 兼容目录。
- 去掉根目录启动和构建应用的命令。应用只通过自己的脚本启动和构建。
- `project-a` 单独启动时只跑自己的 Remote 页面，不再复用 showcase 整站路由。
- showcase 不再提供组织管理、用户协议和隐私政策；这些只留在 admin。

## 非目标

- 不把微前端改成运行时动态装卸插件系统。
- 不把 `@w.ui/wui-react` 改名为 `@pro-react-admin/ui`。
- 不在本轮把 `server/enterprise` 的领域规则全部拆进 API 模块。
- 不改变登录方式、权限模型、审计写入或 HTTP 路径。
- 不把 showcase 演示页、CRM 内存数据或销售完整流程抽成公共包。
- 不要求 shell、两个 Remote 和 starter 改用后台布局。

## 约束

- 共享包不能导入 `apps/`。
- 应用之间不能互相导入实现文件。showcase 里现有的 `@admin` 兼容导出删除，不再从展示站挂上组织管理、协议页和隐私页。
- `wui-react` 继续禁止导入应用 `src/`。
- 目录迁移期间不改租户鉴权、审计事务和 API 契约。
- 文档、CI 和部署说明直接改到新目录和新脚本，不保留旧启动命令。
- 用户未要求提交时，不创建 git commit。

## 方案选择

采用此前选定的做法一：三层公共包。

1. `@w.ui/wui-react`：可发布通用组件。
2. `@pro-react-admin/business-ui`：跨应用后台页面控件。
3. `@pro-react-admin/app-shell`：启动、布局、主题接入。

未采用把 `BusinessPage` 一类控件塞进 `wui-react`，因为那会扩大已发布 npm 包的公开面。也未采用先独立启动、后收公共组件，因为用户要求跨项目组件进入公共层。

## 命名规范

这是本设计的命名决定。

### 规则

- 目录名使用 kebab-case。
- 应用包名与目录对应：`apps/admin-api` 的包名是 `@pro-react-admin/admin-api`。
- 名字描述产品职责，不使用单独的 `api`、`server`、`enterprise-api` 这种看不出配对关系的名字。
- 前端后台叫 `admin`，它的后端叫 `admin-api`，该后端的 Vercel 入口叫 `admin-api-vercel`。
- 已发布 npm 包名 `@w.ui/wui-react` 保持不变。
- 微前端 Remote 名称、端口、环境变量保持 `projectA` / `projectB`、`8081` / `8082`、`MFE_PROJECTA_URL` / `MFE_PROJECTB_URL`。目录可以改成 kebab-case，运行时名字不改。
- 项目注册表改用应用自己的名字。旧键 `default`、`enterprise` 不再作为启动入口。

### 应用对照

| 现在 | 规范后目录 | 规范后包名 | 职责 |
| --- | --- | --- | --- |
| `apps/admin` | `apps/admin` | `@pro-react-admin/admin` | 企业后台前端 |
| `apps/showcase` | `apps/showcase` | `@pro-react-admin/showcase` | 公开展示前端 |
| `apps/shell` | `apps/shell` | `@pro-react-admin/shell` | 微前端 Host |
| `apps/projectA` | `apps/project-a` | `@pro-react-admin/project-a` | 微前端 Remote A；单独启动时只提供自己的 Remote 页面 |
| `apps/projectB` | `apps/project-b` | `@pro-react-admin/project-b` | 微前端 Remote B |
| `apps/starter` | `apps/starter` | `@pro-react-admin/starter` | 轻量脚手架 |
| `apps/api` | `apps/admin-api` | `@pro-react-admin/admin-api` | 后台 API 应用，含自托管与 Vercel 实现 |
| `apps/enterprise-api` | `apps/admin-api-vercel` | `@pro-react-admin/admin-api-vercel` | 后台 API 的 Vercel 部署入口 |
| 无 | `apps/docs` | `@pro-react-admin/docs` | Storybook 与组件文档宿主 |
| 根 `api/` | 删除启动入口 | 不再作为公开启动包 | 实现并入 `apps/admin-api`，不留转发目录 |
| 根 `server/` | 本轮可暂留实现 | `@pro-react-admin/server` | 领域规则与数据库适配器，由 `admin-api` 引用；后续再收入 `admin-api` |

### 包对照

| 包名 | 目录 | 职责 |
| --- | --- | --- |
| `@w.ui/wui-react` | `packages/wui-react` | 可发布通用 UI |
| `@pro-react-admin/business-ui` | `packages/business-ui` | 跨应用后台页面控件 |
| `@pro-react-admin/app-shell` | `packages/app-shell` | 启动、布局、主题接入 |
| `@pro-react-admin/platform` | `packages/platform` | 已有路由、模块注册、MFE 桥 |
| `@pro-react-admin/auth` | `packages/auth` | 已有 RBAC 决策内核 |
| `@pro-react-admin/data` | `packages/data` | 已有 DataProvider |
| `@pro-react-admin/contracts` | `packages/contracts` | 已有前后端契约 |

`src/platform` 里尚未抽完的浏览器平台能力，本轮先随 `app-shell` 以公开导出接入。不在本轮把整个 `src/platform` 一次性搬进 `packages/platform`，因为后者目前是无 React 内核。

## 组件归属规则

1. 无业务身份、可被任意 React 应用使用的控件，进入 `@w.ui/wui-react`。
2. 带后台页面结构、被两个及以上应用使用的控件，进入 `@pro-react-admin/business-ui`。首批是 `BusinessPage`、`FixTabPanel`、`ScrollProgressBar`。
3. 只被一个应用使用的组件，留在该应用的 `src/components`。
4. 应用可以保留适配层，例如给库组件补上本应用的 i18n、路由或地图数据。适配层不复制组件实现。
5. 新开发的公共组件必须带 Story，并能被至少两个应用通过包公开接口引用。
6. `src/components/stateless` 和 `stateful` 里现有的 `@wui` 转发层，在应用改为直接依赖包之后删除。

## 应用如何可插拔

每个应用是组合根：

- 自己声明依赖，例如 `@w.ui/wui-react`、`@pro-react-admin/app-shell`、`@pro-react-admin/business-ui`。
- 自己提供 `dev`、`build`、`typecheck`。
- 自己装配路由、页面和本应用组件。
- 通过 `app-shell` 接入启动能力。后台布局放在共享壳中，由需要后台壳的应用选用。
- `admin` 和 `showcase` 使用共享壳中的后台布局，通过 props 或配置注入本应用的路由表、菜单和产品名。
- `shell`、`project-a`、`project-b` 和 `starter` 可以继续使用自己的布局，也可以改用共享壳中的布局。
- 安装仍使用仓库根的 pnpm workspace 和同一份 lockfile。单独安装指：进入该应用目录或使用 `pnpm --filter <package>` 时，只解析该应用声明的依赖，并且该应用可以独立启动和构建。

`apps/starter` 已经接近这个形态，作为样板。`admin`、`showcase`、`shell`、`project-a`、`project-b`、`docs`、`admin-api` 按同样方式补齐。

根目录不再提供 `pnpm start`、`start:enterprise`、`PROJECT=`、`project:dev` 这类启动或构建应用的命令。启动展示前端用 `pnpm --filter @pro-react-admin/showcase dev`，启动后台前端用 `pnpm --filter @pro-react-admin/admin dev`，启动后台 API 用 `pnpm --filter @pro-react-admin/admin-api dev`。根目录只保留安装、检查、测试这类仓库级命令。

## Storybook

- 宿主迁到 `apps/docs`。
- 扫描 `packages/wui-react`、`packages/business-ui`，以及各应用自己声明要展示的 stories。
- 预览只提供组件所需的主题、路由和 Ant Design Provider。
- 不再为了预览组件去启动企业 API，也不再把根 `src/app/model` 当作 Storybook 的必需依赖。
- 根目录 `.storybook` 和根 Storybook 启动命令删除，预览只从 `apps/docs` 启动。

## 后端命名与独立运行

- `apps/admin-api` 提供 `dev`、`start`、`test`，可以单独拉起后台 API。
- `apps/admin-api-vercel` 只保留 Vercel 部署所需的 Function 入口和准备脚本，实现继续来自 `admin-api` 的公开入口。
- 删除 `apps/api`、`apps/enterprise-api` 和根 `api/server.js` 启动入口，不保留转发目录。
- 文档、CI、部署说明改为新名字。Vercel 项目 Root Directory 改为 `apps/admin-api-vercel`。
- 本轮不改 HTTP 路径、鉴权和数据库行为。

## 实施顺序

这是一个项目，按可验收切片推进，而不是一次搬完。

1. 落地命名：新目录、新包名，删除旧目录和根启动命令，文档、CI、部署说明改到新名字。
2. 建立 `business-ui`，迁入首批跨应用控件，admin 和 showcase 改为从包引用。
3. 建立 `app-shell`，把启动和后台布局从根 `src/app` 抽出。admin 与 showcase 接入后台布局；shell、两个 Remote 和 starter 至少接入启动能力，布局可自备或选用共享壳。
4. `project-a` 单独启动改为自己的 Remote 路由，不再重导出 showcase 路由。
5. showcase 去掉组织管理、用户协议和隐私政策的路由、菜单和导出。首页、演示页、登录回跳里原来指向 `/administration/users` 的入口，改到 showcase 自己现有的页面，不保留旧地址跳转。
6. 给每个应用补齐独立 `package.json`、构建配置和脚本，删除根目录启动和构建应用的命令。
7. 建立 `apps/docs`，迁入 Storybook。
8. 收紧导入边界：应用不得引用根 `src/` 兼容层，包不得引用应用。

每一步都要能单独启动相关应用。admin 继续提供组织管理、协议页和隐私页。showcase 按本设计收口后，不再提供这三块。

## 验收

- `pnpm --filter @pro-react-admin/admin dev` 能启动后台前端。
- `pnpm --filter @pro-react-admin/showcase dev` 能启动展示前端。
- `pnpm --filter @pro-react-admin/admin-api dev` 能启动后台 API。
- `pnpm --filter @pro-react-admin/docs storybook` 能打开组件预览。
- `pnpm --filter @pro-react-admin/project-a dev` 与 `project-b`、`shell` 仍使用原端口和 Remote 名。
- `project-a` 单独打开时看到自己的 Remote 页面，而不是 showcase 的 overview。
- showcase 不再出现组织管理菜单，也不再提供 `/terms`、`/privacy`。
- showcase 页面不再链接 `/administration/users`，旧地址也不做跳转。
- 仓库中不存在 `apps/api`、`apps/enterprise-api`。
- 根 `package.json` 不再提供 `start`、`start:enterprise`、`project:dev` 这类应用启动命令。
- admin 继续提供组织管理、用户协议和隐私政策。
- admin 与 showcase 使用共享壳中的后台布局。
- admin 与 showcase 引用 `BusinessPage` 时来自 `@pro-react-admin/business-ui`。
- 通用控件来自 `@w.ui/wui-react`。
- 应用目录中不再出现 `apps/api`、`apps/enterprise-api`。
- 现有登录、权限、审计和 API 行为与迁移前一致。

## 已确认的产品决定

- `project-a` 单独启动走自己的 Remote。
- 后台布局放在共享壳。
- shell、两个 Remote 和 starter 可以有自己的布局，也可以使用共享壳中的布局。
- 展示站不提供组织管理、用户协议和隐私政策。
- `apps/api`、`apps/enterprise-api` 不做兼容转发。
- 根目录启动和构建应用的命令去掉。
- showcase 里原来指向 `/administration/users` 的入口按最新范围调整，不做兼容跳转。

## 留给实现者的决定

- 各应用默认用 Vite 还是继续双构建器：由该应用自己的脚本决定。
- `src/platform` 浏览器代码是先被 `app-shell` 再导出，还是同步拆出更多小包：只要应用不再通过根别名引用即可。
- showcase 去掉组织管理后，登录成功默认进入 showcase 自己的首页。
