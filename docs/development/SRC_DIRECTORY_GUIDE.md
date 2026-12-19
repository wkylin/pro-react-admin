# 源码职责与扩展入口

本文描述当前路径，整体目标和逐步迁移映射见[目标架构](../architecture/TARGET_ARCHITECTURE.md)。仓库根目录不再放置共享源码目录。各应用和公共包各自保留自己的源码目录。Enterprise 组合、销售和组织管理在 `apps/admin/src`。展示应用在 `apps/showcase/src`。微前端示例在 `apps/shell`、`apps/project-a` 和 `apps/project-b`。

```text
packages/theme/src/       主题 Provider、token 与 Ant Design 主题
packages/i18n/src/        中英文运行时、文案与语言切换控件
packages/app-shell/src/   启动、后台布局、登录页与 React 宿主运行时
packages/auth/src/        同构 RBAC；浏览器会话与权限走 ./browser
packages/data/src/        DataProvider 与缓存；浏览器请求客户端走 ./browser
packages/platform/src/    无 React 的路由归一、模块注册表与 MFE 桥
packages/wui-react/       独立可发布 UI 包
packages/business-ui/     跨应用后台页面控件
server/src/enterprise/    租户身份、RBAC、SQLite 持久化与事务审计；独立 strict 核心
config/                   项目注册表、路由菜单、别名、预算、MFE 与组件库契约
scripts/                  契约检查、生成、工程 CLI、产物组合
apps/admin/src/           Enterprise 组合、后台路由、组织管理、销售、用户协议与隐私政策
apps/showcase/src/        默认展示入口、展示路由、展示页和演示模块
apps/shell/src/           微前端 Host
apps/project-a/src/       微前端 Remote
apps/project-b/src/       微前端 Remote
apps/storybook/           Storybook 宿主
```

启动壳和后台布局由 `@pro-react-admin/app-shell` 提供。浏览器认证在 `@pro-react-admin/auth/browser`，浏览器请求在 `@pro-react-admin/data/browser`。组织管理、用户协议和隐私政策只存在于 `apps/admin`。项目注册表在 `config/project-registry.json`。

## 新增业务

feature 内按 pages/api/model/hooks 组织，不把表单状态加入全局 Store。unknown 响应通过领域 parser 验证；CRUD 可以实现 DataProvider，传输复用 JsonClient，取消信号由消费者传入。业务路由和模块声明放在 feature，应用选择模块并装配主布局；菜单/标题/权限元数据进入 route-policy。具体步骤见[模块指南](../architecture/MODULES.md)。

多个项目通过注册表和脚手架扩展，共享算法放 platform，应用装配放 app-shell。`@routers` 是当前项目构建别名；`@app/routing` 指向展示应用路由。两者用途不同，不通过导入展示路由复用所有业务页面。企业入口示例见[企业资源](../operations/ENTERPRISE.md)，新项目流程见[多项目](./MULTI_PROJECT.md)。

## 依赖方向

应用可以装配 features、公共包和 wui；features 依赖平台与通用能力。`packages/auth`、`packages/data`、`packages/platform` 的默认导出不导入 React 页面，也不导入 `apps/`。wui-react 不导入应用源码。`check:import-boundaries` 扫描静态 import/export 和字面量动态 import；变量拼接导入不属于其完整覆盖范围。

UI 包以 config/library-contract.mjs 管理公开组件，应用组件目录自动生成。Tracking SDK 保留在 app-shell 宿主运行时，不随 UI 包发布。

## 类型边界

根 tsconfig 覆盖 app-shell、theme、i18n、auth、data 与各应用源码。平台、共享层、新业务、应用壳 Store、renderApp/断点 Provider、布局契约与 UI 包执行 strict 检查。server/src/enterprise 的 .mts 业务核心通过 `server/tsconfig.json` strict 门禁；CommonJS HTTP adapter 和其它 API helper 尚未全部类型化。

详细 public 组件和项目接口见[实现参考](../reference/PROJECT_REFERENCE.md)与[组件目录](../components/COMPONENT_CATALOG.md)。
