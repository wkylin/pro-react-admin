# 应用工作区目标与迁移

本文把 `apps/` 目标细化为可独立构建、运行和验收的应用边界。顶层布局遵循产品职责划分，迁移保留现有项目注册、输出目录和部署入口，逐步替换源码位置。

## 目标结构

```text
apps/
├── admin/                  # 企业管理后台，产品应用
│   ├── src/
│   │   ├── app/            # 入口、路由、布局和应用级 Provider
│   │   └── features/       # 仅属于管理后台的业务纵向模块
│   └── package.json
├── showcase/               # 面向外部的公开展示应用
│   ├── src/                # 组件展示、页面示例和产品介绍
│   └── package.json
├── shell/                  # 微前端 Host
├── project-a/              # 微前端 Remote
├── project-b/              # 微前端 Remote
├── admin-api/              # 后台 API，模块化单体服务
│   ├── src/
│   │   ├── app/            # HTTP 入口和依赖装配
│   │   ├── modules/        # identity、administration、sales 等服务端领域模块
│   │   └── adapters/       # SQLite、PostgreSQL 和外部服务适配器
│   └── package.json
└── storybook/              # Storybook 宿主
    ├── .storybook/
    └── package.json

packages/
  ...

examples/
├── multimedia/             # 音视频等独立示例
├── interactive-book/       # 交互书籍示例
└── experimental/           # 暂未纳入产品承诺的实验

docs/                       # 设计决策、架构、开发指南、运维手册
tooling/                    # 稳定后可逐步归集共享构建与校验工具
```

根目录继续保留 pnpm workspace 清单、锁文件、CI 入口和少量仓库级配置。`docs/` 存放可审查的项目文档，`apps/storybook` 提供 Storybook 组件浏览界面。

## 应用职责

| 应用            | 对外职责                             | 允许包含                                                    | 不应承担                                   |
| --------------- | ------------------------------------ | ----------------------------------------------------------- | ------------------------------------------ |
| `apps/admin`    | 租户型企业管理后台                   | 应用装配、布局、路由、后台业务 feature、前端 API 调用       | 组件库实现、数据库驱动、公共展示页         |
| `apps/showcase` | 产品介绍、组件效果和可公开访问的演示 | 展示路由、交互示例、演示数据、营销页面                      | 企业真实数据写入、生产身份与权限规则       |
| `apps/admin-api`      | 企业 API 和持久化业务能力            | HTTP 适配、领域服务、输入验证、数据库适配器、审计和运维命令 | React 页面、浏览器包或把租户授权交给客户端 |
| `apps/storybook`     | 开发者文档和组件浏览                 | 文档站点装配、Storybook 配置、组件说明入口                  | 产品业务状态和生产 API 数据                |

`apps/admin` 与 `apps/showcase` 是独立部署入口，可以使用相同的共享包。它们不通过相互导入来复用代码。需要复用时应先确定是否属于 `packages/` 的稳定能力，页面演示则留在 `examples/` 或 `apps/showcase`。

`apps/admin-api` 先按模块化单体建设。身份、管理和销售分别拥有清晰的业务模块接口，SQLite 与 PostgreSQL 由可替换适配器实现同一持久化约定。只有在部署、扩缩容、故障隔离或团队交付确实要求独立时，才考虑拆成多个服务。

## 当前实现位置

目标结构仍是长期方向。Enterprise 组合、sales、administration、用户协议和隐私政策已迁至 `apps/admin/src`。展示入口、路由、页面和演示模块已迁至 `apps/showcase/src`。Shell、ProjectA、ProjectB 已迁至 `apps/shell`、`apps/project-a`、`apps/project-b`。启动壳、后台布局和共享登录页在 `packages/app-shell`。浏览器认证和请求分别在 `packages/auth` 与 `packages/data` 的 `./browser`。

| 目标位置        | 当前来源                                                                                                                                                                                                 | 主要耦合                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `apps/admin`    | `apps/admin/src`（组合、路由、sales、administration、协议与隐私页）；`packages/app-shell`、`packages/auth`、`packages/data`（共享依赖） | 权限策略和登录页由公共包提供                                        |
| `apps/showcase` | `apps/showcase/src`（默认入口、展示路由、展示页和演示模块）                                                                                              | 默认项目仍复用共享壳层、布局和公共包                                       |
| `apps/shell`    | `apps/shell/src`                                                                                                                                                                                         | Project Registry、Module Federation 插件、Remote URL 和静态部署路径共同配置   |
| `apps/project-a` | `apps/project-a/src`                                                                                                                                                                                      | Remote 名称、开发端口 8081、环境变量和生产路径保持兼容                        |
| `apps/project-b` | `apps/project-b/src`                                                                                                                                                                                      | Remote 名称、开发端口 8082、环境变量和生产路径保持兼容                        |
| `apps/admin-api`      | `apps/admin-api/src/bootstrap`（自托管与 Vercel 实现）；`apps/admin-api-vercel/api/*`（Vercel 部署入口）；`api/github.js`（默认站点 OAuth Function）；`server/src/enterprise`（领域与数据库适配器） | 两种数据库适配器仍在 `server/src/enterprise`            |
| `apps/storybook`     | `apps/storybook/.storybook`、`packages/wui-react`、`packages/business-ui`、`packages/theme`、`packages/i18n`、`packages/app-shell` 与各应用 stories、`docs/` 文档内容                                                                                                     | Storybook 扫描公共包与应用 stories                                      |

代码归属按产品使用方式决定。`features/sales` 的客户与商机流程属于管理后台业务模块，不能因其包含可复用表格就整体移入 `packages/business-ui`。跨多个应用复用的表单布局、字段组件或空状态才适合提炼为业务 UI 包。

浏览器请求客户端在 `packages/data` 的 `./browser`。根目录 `api/` 只保留默认站点 OAuth Function 和本地 SQLite 演示库目录。

## 构建与路由迁移约束

当前 Project Registry 把 `sourceRoot` 解析为仓库相对路径。它同时决定入口、路由、Module Federation expose 和输出目录。`scripts/project-command.mjs`、`config/project-registry.mjs`、Webpack/Vite 配置、路由策略、别名生成和部署脚本会读取这些路径。

项目注册契约使用显式仓库相对路径，并保持输出路径可用。注册表键为 `showcase`、`admin`、`shell`、`project-a`、`project-b`。ProjectA、ProjectB 和 Shell 归入微前端示例时，保持 Remote 名称、开发端口、环境变量和生产 Remote 路径兼容。

路由应由各应用自身装配。管理后台只装配管理后台 feature，公开展示应用只装配展示路由。路由权限策略跟随应用所有权迁移，之后再把应用标识纳入策略键，避免继续依靠一个隐含的全局默认策略。

迁移期间要维持独立可复现的入口。每一步都保留旧命令兼容，直到 CI、部署和文档已切换。源码目录的物理移动应在路径契约、别名和构建测试完成后进行，避免双份入口和过渡期静默回退。

## 分阶段迁移

### 阶段一，稳定目标与约束

记录应用所有者、发布物、数据责任和依赖规则。新增结构图与 current-to-target 对照，建立每个应用的单独类型检查、测试和构建命令。暂不改变目录。

完成条件包括 CI 可分别运行展示、企业后台和 API 检查，跨应用导入由检查器拒绝，开发者能从注册表找到每个应用的源码根和输出目录。

### 阶段二，迁移企业后台入口

以 `enterprise` 为迁移试点。入口组合、后台路由、销售和组织管理已迁到 `apps/admin/src`。共享布局已进入 `packages/app-shell`，platform 仍使用 `src`。后续沿完整销售纵向链路继续迁移权限策略、API 契约、租户授权、审计及数据库边界。

完成条件是 admin 可独立开发和构建，企业构建不再解析展示页路由，演示登录不会请求真实租户数据，真实 API 的身份与租户上下文仍由服务端验证。

### 阶段三，拆分公开展示与示例

展示入口、路由、页面和演示模块已进入 `apps/showcase`。Shell、ProjectA、ProjectB 按当前仓库约定进入 `apps/`，并保持 Remote 名称、端口、环境变量和生产路径。已承诺的公开 URL 暂时保留重定向或兼容路由。

完成条件是 showcase 不依赖 admin feature 或测试租户数据，examples 不进入 admin 产物，普通展示构建不携带未引用的大型实验资源。

### 阶段四，收敛 API 应用

保留现有 SQLite 单实例和 PostgreSQL 部署方式，将 HTTP 入口、领域模块、数据库适配器和运维命令逐步归到 `apps/admin-api`。共用的服务端实现只保留一个受控 workspace 包或直接归 API 应用所有，禁止入口之间相互导入另一个部署应用。

完成条件是 API 契约测试覆盖 SQLite 与 PostgreSQL 适配器，租户隔离、审计事务、迁移、备份恢复和部署入口都有各自的验收任务。生产库迁移另行执行并由运维记录结果。

### 阶段五，独立文档应用与微前端示例

把 Storybook 和文档浏览入口移入 `apps/storybook`。ProjectA、ProjectB 和 Shell 已位于 `apps/`，后续只需确认它们不再成为后台产品发布的隐式依赖。保留根级 `docs/` 作为源码文档和决策记录。

完成条件是 Storybook、文档内容和产品应用可分别构建，微前端示例不再成为后台产品发布的隐式依赖。

## 每阶段的质量门禁

- 变更前记录入口、路由、环境变量、部署产物和外部 URL 的基线。
- 应用之间只通过 `packages/` 的公开导出或网络协议协作。
- 每个应用可在干净 checkout 中独立类型检查、测试和构建。
- 目录迁移不得改变租户授权、身份来源、审计事务或 API 契约。
- 数据库 schema 变更有升级、备份恢复和失败回滚覆盖。
- Build manifest 和 bundle 检查确认展示资源不会泄漏到 admin，实验页面不会进入生产应用。
- 迁移文档列出旧命令、旧路由和旧部署路径的兼容期及删除条件。

目录清晰只是结果之一。应用可独立交付、依赖方向可自动验证、故障和权限问题能定位到所属模块，才是这套工作区结构的验收标准。
