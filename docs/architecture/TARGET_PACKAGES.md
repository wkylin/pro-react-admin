# 目标共享包边界

本文定义 `packages/` 的长期职责与依赖方向。它与[目标工作区结构](./TARGET_ARCHITECTURE.md)配套，描述共享能力如何被应用消费。当前源码尚未全部迁入这些包，目录名只表示目标，不代表迁移已经完成。

## 设计准则

- 应用负责组合业务模块与运行配置。共享包只提供明确、可独立验证的能力。
- 包之间依赖单向。包不能导入 `apps/`，也不能通过根目录别名绕过公开接口。
- 每个包对调用方呈现小而稳定的接口，内部实现可以拆成多个子模块。
- 只有至少两个实际消费者，或确有独立发布、版本治理和测试需求时，才抽成共享包。
- 应用内的完整业务工作流保留在该应用的业务模块中。可复用视觉控件和完整业务域按不同规则管理。
- 依赖注入优先于包间互相导入。登录凭据、当前租户、请求客户端和缓存策略由应用装配。

## 现有实现

| 现有位置                                    | 当前职责                                                                      | 架构限制                                                                             |
| ------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `packages/wui-react`                        | 可独立构建和发布的 React 组件库，包含基础表单、媒体、动画、可视化与编辑器组件 | 发布接口较宽，安装依赖面大。多个组件仍需按需入口和可选 peer 管理                     |
| `packages/auth`                             | 同构 RBAC；浏览器会话、权限钩子和登录相关客户端走 `./browser`                 | 客户端与服务端都出现 auth 名称，必须把浏览器安全上下文与服务端权威逻辑分开           |
| `packages/data`                             | Provider、资源缓存和资源事件客户端；浏览器请求走 `./browser`                  | 与应用实例、请求生命周期和会话失效耦合，须通过明确的配置接口复用                     |
| `packages/platform`、`packages/app-shell`   | 无 React 的路由归一、模块注册表与 MFE 桥；React 宿主运行时和布局在 app-shell | 这些能力不应合并成无法独立验证的大入口                                               |
| `apps/*/src/features/*`                     | 管理、通知、销售、CRM 演示、聊天室等业务模块                                  | `administration`、`sales` 等属于完整业务流程，不能因为多处复用 UI 就整体移入共享包   |
| `packages/business-ui`、`packages/app-shell` | 跨应用后台控件，以及壳层通用 UI 与工具函数                                    | 内容来源和稳定性不同。按依赖与所有者拆分，不能直接整体复制为一个 `shared` 包         |

根工作区目前已包含 `api`、`server`、`apps/admin-api-vercel` 与 `packages/wui-react` 等 workspace。`api` 与 `server` 面向服务端，不属于浏览器端 `packages/auth` 或 `packages/data` 的实现。

## 目标包职责

### `packages/contracts`

维护前后端共同理解的消息格式，包括输入输出 schema、错误代码、分页、资源标识、版本和事件类型。边界值要能在运行时验证，TS 类型应从同一 schema 导出或与 schema 由同一源生成。此包不依赖 React、数据库驱动、应用路由或环境变量，也不包含实体仓储模型和密钥。

### `packages/ui`

提供不知晓租户、用户角色和业务 API 的通用视觉控件。它对应当前 `packages/wui-react`，但目录与包名可分阶段调整。现有 npm 包名 `@w.ui/wui-react` 和公开子路径是已发布接口。迁移初期应保持该包名、exports、样式入口和 peer dependency 行为，除非另行规划兼容发行。不能因为目标目录叫 `ui` 就改变用户安装路径。

### `packages/business-ui`

承载跨应用或多个业务域都使用的业务外观控件与交互模式，例如组织选择器、带字段权限提示的数据表格和状态徽标。组件通过 props 接受选项、状态和动作，不自行读取登录会话、发请求或做服务器授权。

这个包不承载 CRM、销售、审批等完整流程，也不承载某个应用的页面。完整页面、流程状态机、领域校验和 API 调用归拥有该业务的应用模块。若只有一个消费者，继续留在该应用的 `features/<domain>` 中。

### `packages/auth`

提供浏览器侧身份会话、客户端权限快照、登录状态订阅和安全的认证客户端接口。依赖浏览器环境的实现应限制在 browser export。演示登录适配器与企业身份适配器可实现同一客户端接口，并由 app 显式选择。

服务端的密码验证、租户成员资格、角色授权、会话吊销和审计仍归 `apps/admin-api` 的认证与策略模块。浏览器 `auth` 的状态用于体验控制，不能授予服务器权限。共享的 claim、错误、会话 token 壳结构等只放 `contracts`，其中不得放会话密钥或服务端校验策略。

### `packages/data`

提供浏览器端数据访问契约、HTTP adapter、分页与取消语义、资源缓存和失效订阅客户端。传输凭据、租户上下文、缓存实现和事件来源由构造函数注入。此包不包含 SQL、迁移、数据库连接池，也不自行决定用户是否有权读写记录。

服务端 SQLite/PostgreSQL 仓储是 `apps/admin-api` 内部 adapter。两端可消费相同的 `contracts`，但不能共享数据库仓储代码。

### `packages/platform`

提供与特定业务域无关的宿主能力，包括应用启动装配、通用导航与路由算法、模块注册、MFE Host/Remote 桥接和生命周期管理。其职责是把公开接口组合为可用运行环境。它不定义销售菜单、成员审批流程、角色默认值或业务文案。

当前浏览器宿主能力已按 `auth`、`data`、`platform` 与 `app-shell` 的公开接口拆分。后续继续按这些公开接口演进，避免再形成一个无法独立验证的大包。

## 依赖方向

```mermaid
flowchart TD
  Contracts[contracts]
  UI[ui]
  Auth[auth]
  Data[data]
  BusinessUI[business-ui]
  Platform[platform]
  Admin[apps/admin]
  Showcase[apps/showcase]
  Docs[apps/storybook]
  API[apps/admin-api]
  Examples[examples]

  Auth --> Contracts
  Data --> Contracts
  BusinessUI --> UI
  BusinessUI --> Contracts
  Platform --> UI
  Platform --> Auth
  Platform --> Data
  Platform --> Contracts
  Admin --> Platform
  Admin --> BusinessUI
  Admin --> Auth
  Admin --> Data
  Admin --> Contracts
  Showcase --> UI
  Showcase --> Platform
  Docs --> UI
  API --> Contracts
  Examples --> UI
  Examples --> BusinessUI
```

箭头表示依赖方向。`auth` 和 `data` 之间不建立直接依赖。需要传递认证上下文时，由 `platform` 或应用装配时注入。`business-ui` 也不依赖 `auth` 与 `data`，它通过公开 props 接受应用已经计算好的展示状态。

约束如下。

1. `contracts` 是叶子包，不依赖其它 workspace 包。
2. `ui` 不导入业务包、认证包或应用源码。
3. `auth` 和 `data` 可以依赖 `contracts`，不能反向依赖宿主应用。
4. `platform` 可以组合 `ui`、`auth`、`data` 与 `contracts`，不得依赖某个具体业务 feature。
5. `business-ui` 仅依赖 `ui` 与稳定的共享类型。它不是业务领域的上层应用。
6. `apps/*` 是组合根。包不允许导入任何 app 的实现文件。
7. `examples` 可以消费公开包。正式应用不能导入 `examples`。
8. `apps/admin-api` 只消费与服务端兼容的 `contracts` 导出。浏览器包不能被 Node 服务端通过深层路径导入。

## 现有代码迁移映射

| 现有实现                                                               | 目标位置                      | 迁移规则                                                                                         |
| ---------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------ |
| `packages/wui-react/src`                                               | `packages/ui/src`             | 保持现有 npm 名、子路径 exports 和 CSS 入口。迁移目录不触发公开 API 的破坏性改变                 |
| `packages/auth` 的 model、services、hooks 与 `./browser`               | `packages/auth`               | 浏览器认证走公开 `./browser`。服务端身份、租户、角色和审计仍留在服务端                                 |
| `packages/data` 的 provider、cache 与 `./browser` 请求客户端           | `packages/data`               | 用公开构造接口接入 feature。请求层可通过 adapter 注入                                            |
| `packages/platform` 与 `packages/app-shell` 的 modules、navigation、mfe | `packages/platform` 与 `packages/app-shell` | 路由归一化、注册表 v2、版本区间和 MFE 桥在 `@pro-react-admin/platform`。React 壳、菜单过滤和布局在 app-shell |
| `packages/business-ui` 中跨模块可复用且无身份依赖的业务控件            | `packages/business-ui`        | BusinessPage、FixTabPanel、ScrollProgressBar 已进入该包。剩余通用函数分别归 app 内部或相应平台包 |
| `apps/admin/src/features/administration`、`apps/admin/src/features/sales` | `apps/admin/src/features`     | administration 与 sales 已迁入 admin。保留业务流程所有权，只提取真实跨应用视觉元素 |
| `apps/showcase/src/features/crm` 与 `pagePatterns`                                   | `apps/showcase` 或 `examples` | 先按演示价值与复用目的归属，演示 mock 和企业持久化 API 不共享隐式状态                            |
| API request/response 和事件定义                                        | `packages/contracts`          | 从实际稳定的调用中提取，使用运行时 schema 验证。先维护兼容的版本策略                             |

不要再建立根目录 `src/shared`。提取时逐个看拥有者、运行环境和消费者。仅仅因为代码“看起来通用”不构成建立包接口的理由。

## 渐进迁移顺序

1. **冻结接口与依赖规则。** 定义 workspace 包命名、公开 exports、browser/node 运行环境标签和禁止导入规则。CI 从现有路径开始检查，不要求先搬文件。
2. **先固化共享契约。** 从当前销售 API 中选一个端到端切片，提取最小可运行时校验的请求、响应、分页和错误 contracts。确认前后端对同一 schema 的消费方式。
3. **保留 UI 发布兼容。** `packages/wui-react` 先作为 `packages/ui` 的过渡实现，稳定 npm name 与子路径。按依赖可选性继续整理入口，避免将所有 peer 作为无差别必需依赖。
4. **提取 auth 与 data。** 分别建立独立 package tests 和 exports。应用通过 `platform` 注入身份与数据实例。对照浏览器单测和 Enterprise API E2E 验证租户切换、撤权、取消和缓存失效。
5. **提取平台宿主。** 只有 default 展示入口、admin 或 MFE 确实共同消费的启动、路由、模块和桥接逻辑才进入 `platform`。未使用的抽象继续留在 app。
6. **建立 `business-ui`。** 从已被两个业务模块实际复用的控件开始。完整流程仍留在相应业务模块。
7. **收紧工作区检查。** 每个包有 `exports` 白名单、独立类型检查、契约测试和消费者 smoke test。移除临时 aliases 与跨包深层路径导入。

每次只迁移一个可验收切片。旧接口与新包并行期间用 adapter 保持调用路径，不长期维护两份业务实现。每阶段保持已有 Webpack、Vite、MFE、组件库发布和 Enterprise API 构建可用。

## 完成标准

- 包目录的公开 `exports` 可作为调用方唯一入口，消费者不依赖包内深层路径或 `src` alias。
- 依赖检查在 CI 中阻断反向依赖与循环依赖，规则覆盖 TypeScript、动态 import 和路径别名解析。
- `ui` 的旧 npm 导入路径仍可用，除非经历显式的大版本弃用流程。
- `auth` 浏览器状态变化不能放宽 `apps/admin-api` 的服务端授权。关键测试直接调用 HTTP 边界验证拒绝路径。
- `data` 的缓存、取消和请求身份由实例级注入。应用之间与租户切换之间不会共享用户数据缓存。
- `business-ui` 的 Storybook 或包测试不需要启动 Enterprise API，业务规则测试由拥有该规则的 app feature 负责。
- `contracts` 的浏览器和 Node 导入均可运行时验证，并有兼容性测试。
- 包只有稳定消费者和所有者明确后才发布。workspace 可见不代表每个包都要发布到 npm。
