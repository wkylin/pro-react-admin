# 目标架构与演进路线

本文定义仓库未来的整体结构，作为后续目录迁移和功能改造的约束。当前实现请看[技术架构现状](./ARCHITECTURE.md)。目标不会一次性通过搬目录达成，每一步都要保留可运行、可验证的主干。

## 架构目标

Pro React Admin 逐步收敛为一个 pnpm 工作区。应用是可独立启动、构建和部署的组合根，可复用能力通过有明确公开接口的包提供。示例与产品应用隔离，根目录保留仓库工具链和工程配置。

```text
pro-react-admin/
├── apps/
│   ├── admin/                 # 企业管理应用
│   ├── showcase/              # 面向公开访问的组件与功能演示
│   ├── api/                   # 企业 API 模块化单体
│   └── docs/                  # 文档站与组件文档展示
├── packages/
│   ├── ui/                    # 通用基础 UI
│   ├── business-ui/           # 可复用企业业务交互组件
│   ├── auth/                  # 浏览器侧身份和授权能力
│   ├── data/                  # 浏览器侧数据访问与缓存
│   ├── platform/              # 应用壳、路由、模块装配和运行时能力
│   └── contracts/             # 前后端共享的数据与错误契约
├── examples/
│   ├── micro-frontend/        # 微前端独立示例
│   ├── multimedia/            # 多媒体独立示例
│   ├── interactive-book/     # 交互式书籍示例
│   └── experimental/         # 隔离的实验项目
├── docs/                      # 架构、决策、开发和运维文档
├── tooling/                   # 稳定后逐步归拢的构建、检查与项目工具
├── config/                    # 迁移期共享配置，按归属逐步移入 apps/tooling
└── package.json               # 工作区命令入口与版本协调
```

`apps/storybook` 是可运行的 Storybook 组件展示应用。根 `docs/` 是工程文档的权威来源，保存架构决策、操作手册和开发指南。展示应用中的简单交互示例留在 `apps/showcase`。需要独立入口、独立依赖或独立运行周期的示例进入 `examples/`。

## 应用与包的分工

| 区域                   | 负责内容                                                 | 不负责内容                                         |
| ---------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `apps/admin`           | 企业工作区、管理与销售领域页面、应用路由和产品配置       | 通用 UI 基础库、可跨应用平台算法、服务器数据库实现 |
| `apps/showcase`        | 公开演示、模板预览、组件交互示例                         | 企业生产数据和企业 API 写入                        |
| `apps/admin-api`             | HTTP 入口、企业领域用例、服务端授权、数据库适配器        | 浏览器界面和浏览器状态                             |
| `apps/storybook`            | 文档导航、组件文档、Storybook 或同类文档预览             | 生产管理功能                                       |
| `packages/ui`          | 无业务含义的基础控件和布局原语                           | 租户、销售、审批等产品规则                         |
| `packages/business-ui` | 被多个领域复用的企业级交互组件和表格/表单模式            | 完整的客户或审批业务流程                           |
| `packages/auth`        | 浏览器可安全使用的登录会话、权限状态和授权判断           | 服务端身份验证密钥、租户可信判定和服务端授权       |
| `packages/data`        | 浏览器数据客户端、查询、缓存和资源失效处理               | 数据库连接、服务端持久化和授权决策                 |
| `packages/platform`    | 多应用共用的启动、导航、模块装配、主题和 Remote 宿主能力 | 具体领域流程和业务数据模型                         |
| `packages/contracts`   | 经运行时校验的请求、响应、错误和事件数据契约             | UI 状态、数据库 ORM 实体和隐式权限推断             |
| `examples/`            | 有独立运行价值的教学或实验工程                           | 生产应用的隐式依赖                                 |

销售、客户、审批和组织管理属于应用拥有的领域模块。`business-ui` 只承载跨领域复用并已有多个真实消费者的交互组件。权限组件接收应用计算好的权限属性，不负责自行读取会话或决定授权。

## 依赖方向

```mermaid
flowchart TD
  Auth[packages/auth] --> Contracts[packages/contracts]
  Data[packages/data] --> Contracts
  BusinessUI[packages/business-ui] --> Contracts
  BusinessUI --> UI[packages/ui]
  Platform[packages/platform] --> Contracts
  Platform --> Auth
  Platform --> Data
  Platform --> UI
  Admin[apps/admin] --> Platform
  Admin --> BusinessUI
  Admin --> Auth
  Admin --> Data
  Admin --> Contracts
  API[apps/admin-api] --> Contracts
  Showcase[apps/showcase] --> Platform
  Showcase --> UI
  Docs[apps/storybook] --> UI
  Examples[examples] --> UI
  Examples --> BusinessUI
```

箭头从使用方指向依赖方。`apps/*` 可以组合包，包不能导入任何应用源码。`contracts` 是无应用状态的叶子包。`auth` 与 `data` 通过构造参数或小接口接收会话和请求依赖，避免互相依赖。`platform` 可以组合通用能力，不能被领域功能反向依赖。`business-ui` 不读取浏览器路由、身份单例或业务 Provider。服务端身份和数据库模块留在 `apps/admin-api`。

新增 workspace package 需要真实的独立消费者、可说明的公开接口和独立测试价值。仅仅移动文件或给目录加 `package.json` 不算完成模块化。避免通过跨包相对路径访问 `src` 或 `dist`，调用方只能使用包的公开 exports。

## 当前结构与目标映射

当前仓库已经有 `apps/admin/src` 的 Enterprise 组合、销售与组织管理 feature，展示应用在 `apps/showcase/src`，微前端示例在 `apps/shell`、`apps/project-a` 和 `apps/project-b`。启动壳和后台布局在 `packages/app-shell`，跨应用后台控件在 `packages/business-ui`。主题、文案、浏览器认证和请求分别在 `packages/theme`、`packages/i18n`、`packages/auth` 与 `packages/data`；无 React 的路由归一、模块注册表与 MFE 桥在 `packages/platform`。仓库根目录不再放置共享源码目录。`packages/wui-react` 是可独立构建的 UI 包。API 宿主实现已在 `apps/admin-api`，`server/src/enterprise` 仍拥有领域规则和数据库适配器，`apps/admin-api-vercel` 是 Vercel 部署入口。目标边界尚未完全对齐。

| 当前路径                                                                | 目标归属                            | 迁移判断                                                                                                     |
| ----------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `apps/admin/src`；`packages/app-shell` 共享壳 | `apps/admin` 与 `packages/platform` | 应用组合、销售和组织管理已迁入 admin；再将被第二个应用真实复用的壳能力提到 platform                            |
| `apps/showcase/src`、`apps/shell/src`、`apps/project-a/src`、`apps/project-b/src` | `apps/showcase` 与微前端应用     | 展示页归 showcase；Shell、ProjectA、ProjectB 按当前约定放在 apps，并保持 Remote 契约                           |
| `apps/admin/src/features/administration`、`apps/admin/src/features/sales` | `apps/admin/src/features`           | administration 与 sales 已由 admin 拥有。通用交互部件出现第二个真实调用方后再抽到 business-ui |
| `packages/auth`                                                         | `packages/auth`                     | 浏览器会话和授权客户端走 `./browser`。服务端认证留在 API                                                     |
| `packages/data`                                                         | `packages/data`                     | 以公开 Provider/Client 接口为边界。浏览器请求客户端走 `./browser`                                           |
| `packages/platform`、`packages/app-shell`                               | `packages/platform` 与 `packages/app-shell` | 无 React 内核在 platform；React 宿主运行时、菜单过滤和布局在 app-shell                                 |
| `packages/wui-react`                                                    | `packages/ui`                       | 目录可逐步调整，npm 包名和公开导出需保持兼容，避免无意中破坏已发布使用方                                     |
| `api/`、`server/src/enterprise/`、`apps/admin-api-vercel/`                    | `apps/admin-api`                          | 先明确共享领域用例和 SQLite/PostgreSQL 适配器，再统一部署入口，不合并掉独立部署能力                          |
| `docs/`、`apps/storybook/.storybook`                                         | 根 `docs/` 与 `apps/storybook`           | 工程文档继续留根。文档 UI 和组件预览已迁入独立应用                                                           |
| `config/`、`scripts/`、`build/`                                         | 根工具链，长期归 `tooling/`         | 等项目注册和命令不再依赖 `src` 假设后再移动                                                                  |

迁移时保持 `src` 兼容层短期存在，避免项目注册、构建器、路由策略、Storybook、MFE 和部署配置同时断裂。映射细节分别见[应用工作区目标](./TARGET_APPS.md)、[包边界目标](./TARGET_PACKAGES.md)和[API 目标](./TARGET_API.md)。

## 迁移顺序

### 阶段一，建立架构护栏

1. 记录当前应用入口、路由、构建产物、部署目标和公开包 exports，形成可比较的基线。
2. 将工作区规则写进 CI，禁止应用互相导入、包反向导入应用、包绕过公开 exports 访问其他包内部文件。
3. 保留现有路径和构建命令，先确保 `default`、`enterprise`、Storybook、MFE 和服务端测试稳定。

### 阶段二，形成独立应用组合根

1. 先完成 `apps/admin` 和 `apps/showcase` 的责任清单与入口配置。
2. 用注册表显式指向应用根目录，删除“所有项目源码必须位于 `src` 下”的隐含假设。
3. 销售页面与 feature 已作为首条应用代码迁移切片进入 `apps/admin/src`；权限策略、契约、API 用例、数据库适配器和共享 administration/platform 仍通过现有路径提供。
4. 保持现有 URL、角色行为、Mock/真实 API 分流和部署产物语义。

### 阶段三，按真实复用提取 packages

1. 先稳定 `contracts` 的运行时 schema 和类型导出，再分别迁移 `ui`、`auth`、`data`。
2. 提取 `platform` 时只移动已有多个应用消费者的中立能力。
3. 有多个领域调用方且接口稳定后，再提取 `business-ui`。
4. 每个迁移批次都由公开导出测试和应用构建验证。包版本和已有 npm 导出必须显式兼容。

### 阶段四，统一 API 与内容归属

1. 将 `api`、`server` 和 `apps/admin-api-vercel` 的角色落到 `apps/admin-api` 结构中，保留 SQLite 单实例和 PostgreSQL 独立部署适配器。
2. 把默认应用中的页面逐个分为 showcase、admin feature 或独立 example，并从 admin 构建中移除 showcase 路由和重型依赖。
3. 将 Storybook 和文档浏览界面迁入 `apps/storybook`。根 `docs/` 继续保存权威 Markdown、ADR 和 runbook。
4. 最后再归拢构建脚本和配置到 `tooling/`，并移除完成迁移的旧别名与兼容路径。

各阶段可并行准备独立的目录盘点、包合同和 API 迁移方案。实际代码移动要由单一迁移负责人统一合入，避免多个分支同时改构建别名和项目注册表。

## 每批迁移的验收

- 管理应用、演示应用、文档应用和 API 各自能单独构建或启动，目标环境配置明确。
- 依赖检查可在 CI 中识别反向导入和绕过 package exports 的访问。
- 路由、菜单、权限、租户隔离和身份状态不因目录移动改变。
- API 请求与响应使用同一组可运行时校验的契约，未知响应不会直接进入业务状态。
- SQLite 与 PostgreSQL 适配器通过相同领域测试。审计与业务写入的事务边界经测试。
- 示例、媒体和实验依赖不进入企业管理产物。
- 构建、迁移、备份/恢复、错误监控和部署回滚均有可执行验证。测试通过不替代目标生产环境验收。

目标是模块化单体工作区。拆成更多服务、运行时插件或新的数据库服务需要独立部署、扩缩容或信任隔离方面的实际需求和运行证据。
