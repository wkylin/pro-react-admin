# pnpm Workspace 最优拆分架构与实施路线

本文档在[目标架构与演进路线](./TARGET_ARCHITECTURE.md)基础上，给出面向**最小依赖隔离、零代码重复、低上手门槛与保留全量能力**的最优 `pnpm-workspace.yaml` 拆分方案。

## 核心原则

不机械割裂功能，也不让同一份基础能力维护两套实现，而是按**“底座包（Packages）→ 交付应用（Apps）→ 独立示例（Examples）”**三层收敛：

1. **底座包层（`packages/*`）**：抽取跨应用复用的契约、UI 组件、认证客户端、DataProvider 与平台宿主能力，依赖严格单向，禁止反向导入任何 `apps/*`。
2. **应用交付层（`apps/*`）**：每个应用拥有独立的 `package.json` 与最小运行时依赖——轻量化脚手架不背负企业后端依赖，企业全栈应用不背负展示玩具依赖。
3. **百宝箱与实验层（`apps/showcase` 与微前端示例）**：Three.js、Monaco/Sandpack 编辑器、AI 工作台、音视频播放器、大屏可视化、微前端等重型探索全部隔离在展示与示例区，完整保留但不污染核心模板。

## 工作区拓扑

```text
pro-react-admin/
├── pnpm-workspace.yaml
├── packages/                   # 底层工程化与共享底座
│   ├── contracts/              # @pro-react-admin/contracts（零依赖纯 TS 契约：分页、包络、模块协议）
│   ├── auth/                   # @pro-react-admin/auth（同构 RBAC 权限评估与资源范围决策内核）
│   ├── data/                   # @pro-react-admin/data（DataProvider 契约、REST/内存适配器与作用域 TTL 缓存）
│   ├── platform/               # @pro-react-admin/platform（路由归一化、模块注册表 v2、MFE 桥；源码别名 @host）
│   ├── wui-react/              # @w.ui/wui-react（可独立发布的通用 UI 组件包）
│   └── business-ui/            # [后续批次] 跨领域复用业务控件
├── apps/                       # 对外交付产品（独立最小依赖）
│   ├── starter/                # @pro-react-admin/starter（轻量现代化 React Admin 脚手架：Vite + BrowserRouter + 免登录角色沙盒）
│   ├── admin/                  # @pro-react-admin/admin（完整企业级全栈 RBAC 后台前端）
│   ├── admin-api/              # @pro-react-admin/admin-api（自托管与 Vercel 宿主；领域规则仍在 server/src/enterprise）
│   ├── admin-api-vercel/       # @pro-react-admin/admin-api-vercel，重新导出 admin-api 的 Vercel Function
│   ├── showcase/               # @pro-react-admin/showcase（默认展示入口、展示页和演示模块）
│   ├── shell/                  # @pro-react-admin/shell（微前端 Host）
│   ├── project-a/              # @pro-react-admin/project-a（微前端 Remote）
│   ├── project-b/              # @pro-react-admin/project-b（微前端 Remote）
│   └── storybook/              # @pro-react-admin/storybook（Storybook 宿主）
├── api/ & server/              # 默认站点 OAuth 与企业领域规则、存储适配器
└── docs/                       # 工程文档、ADR 与运维手册
```

## 各工作区职责与依赖边界

| 工作区                                   | 包名                                                                  | 职责定位                                                                                        | 依赖策略                                                                            |
| ---------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `packages/contracts`                     | `@pro-react-admin/contracts`                                          | 分页查询、API 响应包络、模块契约 v2 元数据与运行时守卫                                          | **零运行时依赖**，所有 app 与后端可安全共享                                         |
| `packages/auth`                          | `@pro-react-admin/auth`                                               | 同构 RBAC 权限与资源作用域决策内核（`permits`、`scopedDecision`、`evaluateAccessRequirements`） | 仅依赖 `@pro-react-admin/contracts`，零 UI/框架耦合                                 |
| `packages/data`                          | `@pro-react-admin/data`                                               | `DataProvider` 契约、REST 适配器、内存沙盒适配器与 15s 作用域隔离 TTL 缓存                      | 仅依赖 `@pro-react-admin/contracts`，零 UI/框架耦合                                 |
| `packages/platform`                      | `@pro-react-admin/platform`                                           | 路由树归一化、模块注册表 v2、版本区间与微前端消息桥。源码别名 `@host`（`@platform` 指向 `packages/app-shell/src/platform`） | 仅依赖 `@pro-react-admin/contracts`。权限表与 React 视图由应用注入，不反向依赖 auth/data |
| `packages/wui-react`                     | `@w.ui/wui-react`                                                     | 通用基础与复合 UI 组件库，支持 ESM/CJS/CSS 按子路径导出                                         | 仅声明 React/Antd 等 peerDependencies                                               |
| `apps/starter`                           | `@pro-react-admin/starter`                                            | 面向外部团队的轻量现代化起手模板：Vite、BrowserRouter、即时角色权限切换、用户 CRUD 与审计示例   | **极简独立依赖**（仅核心 UI + `contracts` / `auth` / `data` / `platform`），无重型演示或后端依赖 |
| `apps/admin`                             | `@pro-react-admin/admin`                                              | 企业级多租户后台：租户登录、TOTP、独立审批、持久化审计、销售工作区                              | 逐步实现独立最小依赖，与 `admin-api`/`server`/`admin-api-vercel` 配合               |
| `apps/admin-api` / `server` / `apps/admin-api-vercel` | `@pro-react-admin/admin-api` / `@pro-react-admin/server` / `@pro-react-admin/admin-api-vercel` | 宿主在 `apps/admin-api`；SQLite 与 PostgreSQL 用例、RBAC 和事务审计仍在 `server` | 服务端依赖隔离，不引入 React/浏览器包。自托管入口是 `apps/admin-api` 的 `dev`/`start` |
| 根 `.`                                   | `pro-react-admin`                                                     | 工作区编排、质量门禁、部署脚本与工程文档                                                        | 不放置共享应用源码；应用和公共包各自保留 `src/`                                      |

## 依赖方向

```mermaid
flowchart TD
  Contracts["@pro-react-admin/contracts"]
  Auth["@pro-react-admin/auth"] --> Contracts
  Data["@pro-react-admin/data"] --> Contracts
  Platform["@pro-react-admin/platform"] --> Contracts
  Wui["@w.ui/wui-react"]
  Starter["apps/starter"] --> Contracts
  Starter --> Auth
  Starter --> Data
  Starter --> Platform
  Admin["apps/admin"] --> Contracts
  Admin --> Platform
  Admin --> Auth
  Admin --> Data
  Admin --> Wui
  API["api / server / apps/admin-api-vercel"] --> Contracts
  Showcase["apps/showcase"] --> Contracts
  Showcase --> Auth
  Showcase --> Data
  Showcase --> Platform
  Showcase --> Wui
```

## 分批落地路线

1. **Batch 1（已完成）**：
   - 更新 `pnpm-workspace.yaml`，正式纳入 `packages/contracts` 与 `apps/starter`；
   - 落地 `@pro-react-admin/contracts`（分页、API 包络、模块契约 v2 + TypeScript 编译产物 + Node 原生单测）；
   - 落地轻量现代化脚手架 `apps/starter`（独立最小依赖 + Vite + BrowserRouter + 免登录角色切换沙盒 + 标准业务 CRUD 示例）；
   - 将 `packages/contracts` 纳入 `check:import-boundaries` 导入边界校验，并在根 `package.json` 暴露工作区快捷脚本，确保原有门禁全绿。
2. **Batch 2（本轮已完成 —— 共享认证与数据底座抽离）**：
   - 从 `src/platform/data` 抽离 `@pro-react-admin/data`（REST/内存适配器与作用域隔离缓存引擎），从 `src/platform/auth` 抽离 `@pro-react-admin/auth`（同构 RBAC 决策与评估内核）；
   - `src/platform/data` 与 `src/platform/auth/model/policy.ts` 直接复用上述包，`apps/starter` 同步接入 `@pro-react-admin/auth` 与 `@pro-react-admin/data`，消除重复代码。
3. **平台宿主抽离（已完成，衔接 Batch 2）**：
   - 落地 `@pro-react-admin/platform`：`normalizeRouteTree`、`createModuleRegistry`、`satisfiesVersionRange` 与 `createMfeBridge`；
   - 路由归一、模块注册表与 MFE 桥进入 `@pro-react-admin/platform`。菜单过滤现位于 `packages/app-shell/src/platform/navigation/menu.ts`，因为它依赖应用权限快照和 React Router；
   - `apps/starter` 用同一套路由归一化与模块注册表挂载工作台页面。根路径 `/` 保持应用私有，不进入模块契约。
4. **Batch 3（企业后台功能收口）**：
   - 组织管理、用户协议和隐私政策已迁入 `apps/admin`。企业错误路由不再引用展示页；
   - 共享布局已进入 `packages/app-shell`。admin 与 showcase 使用后台布局，构建时用 `@routers` 选择各自路由；
   - 共享登录页在 `packages/app-shell`。企业真实模式使用企业登录页；
   - 自托管进程和 Vercel Function 的实现已进入 `apps/admin-api`。`apps/admin-api-vercel/api/*` 是 Vercel 部署入口。`api/github.js` 仍是默认站点的独立 OAuth Function。`server/src/enterprise` 继续拥有租户授权、审计事务和两种数据库适配器，尚未按领域拆进 `apps/admin-api/src/modules`。
5. **Batch 4（展示与微前端迁入 apps）**：
   - 默认入口、展示路由、展示页和演示模块已迁入 `apps/showcase`。Shell、ProjectA、ProjectB 已迁入 `apps/shell`、`apps/project-a`、`apps/project-b`。旧命令、输出目录、Remote 名称、端口和环境变量保持不变。
   - 启动壳和布局已进入 `packages/app-shell`。浏览器认证、请求和 React 宿主运行时已分别进入 `packages/auth`、`packages/data` 与 `packages/app-shell`。仓库根目录不再放置共享源码目录。
