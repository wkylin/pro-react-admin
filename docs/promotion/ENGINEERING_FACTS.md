# 工程事实与基准（Engineering Facts & Benchmarks）

> 面向企业团队的可插拔 React 前端底座：用可验证的工程约束、质量门禁与可运行参考实现，替代只靠页面数量堆砌的后台模板。
>
> 本页只记录**可复现的事实**与**带环境的本地基准**，不把未验证的数字、客户数量或跨框架结论写成宣传语。数据快照：**2026-12-20**；详细声明边界见文末与[推广执行包](./README.md)。

## 一页速览

| 类别         | 事实                                                                                                                            | 复现方式或来源                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 运行环境     | Node.js `>=22.22.2`、pnpm `>=11`                                                                                                | [`package.json`](../../package.json) 的 `engines`                                                                                                    |
| 技术基线     | React 19.3、Ant Design 6.6、React Router 7.18、Zustand 5.0、TypeScript 6.0、Vite 8.3+、Webpack 5.112、Storybook 10.6、Jest 30.5 | [`package.json`](../../package.json) / [`docs/reference/PROJECT_REFERENCE.md`](../reference/PROJECT_REFERENCE.md)                                    |
| 工作区       | 21 个 pnpm workspace 项目，覆盖展示应用、企业应用、微前端宿主/远程、两个 API 宿主、组件库与共享包                               | [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml) / `pnpm install --frozen-lockfile`                                                                |
| 架构治理     | 5 个前端/构建目标；项目注册表、模块兼容契约、导入边界、路由策略、Storybook Props 校验与文档同步                                 | [`config/project-registry.json`](../../config/project-registry.json)、[`scripts/check-package-scripts.mjs`](../../scripts/check-package-scripts.mjs) |
| 质量门禁     | `ci:quality` 串联 **18** 个检查命令；根目录共 **106** 个脚本                                                                    | `pnpm run ci:quality`、`pnpm run check:scripts`                                                                                                      |
| 路由策略     | **93** 条路由策略（权限、标题、菜单、可用性）                                                                                   | [`config/route-policy.json`](../../config/route-policy.json)                                                                                         |
| 组件库       | **15** 个公开组件、**7** 个分组、`package.json` 声明 **25** 个导出入口，MIT 协议                                                | [`config/library-contract.mjs`](../../config/library-contract.mjs)、[`packages/wui-react/package.json`](../../packages/wui-react/package.json)       |
| Storybook    | **160** 个 UI 条目具备同目录 stories 与 Docs（143 个 Autodocs + 17 个 MDX 页面）                                                | `pnpm run check:stories`                                                                                                                             |
| 测试资产     | **183** 个测试/规格文件；其中 **27** 个 Playwright 浏览器规格                                                                   | `git ls-files` 统计规则见下方“复现协议”                                                                                                              |
| 文档资产     | **113** 个 Markdown 文档；**100** 个项目文档通过链接、锚点与命令校验                                                            | `pnpm run check:docs`                                                                                                                                |
| 产物预算     | 初始 JS/CSS 预算上限 3,355,443 B；单资源上限 3,145,728 B；配置记录 2026-12-20 默认入口实测约 2.26 MiB                           | [`config/bundle-budget.json`](../../config/bundle-budget.json)                                                                                       |
| 版本兼容验证 | Node 22.24.0 + pnpm 11.29.1 与 Node 24.19.0 + pnpm 12.16.1 均可运行仓库检查                                                     | 见下方“兼容性验证”                                                                                                                                   |

## 本地参考测量

以下为 **2026-12-20** 在单台机器上的单次采样，用于观察量级与复现基准，不代表 CI 机器、生产环境或跨框架比较结论。

环境：macOS arm64（Apple Silicon）、Node `v24.19.0`、pnpm `12.16.1`、依赖已安装（warm cache）。

| 检查               | 命令                                                                                                     | 耗时    | 结果                                                       |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------- |
| 根脚本与引用检查   | `pnpm run check:scripts`                                                                                 | 0.71 s  | 106 个脚本通过语法、文件、二进制与引用检查                 |
| 文档一致性检查     | `pnpm run check:docs`                                                                                    | 0.50 s  | 项目参考与源契约一致；100 个项目文档通过链接/锚点/命令校验 |
| 类型检查           | `pnpm run typecheck`                                                                                     | 14.05 s | 通过                                                       |
| 组件回归样例       | `pnpm exec jest --config=tests/unit/config.cjs packages/wui-react/src/media/InteractiveBook --runInBand` | 3.47 s  | 9 个套件、128 个用例通过                                   |
| API / 企业服务测试 | `pnpm run test:api`                                                                                      | 6.03 s  | 104 个测试通过                                             |

说明：

- 耗时包含 pnpm 与 Node 进程启动，受机器、磁盘缓存和并行负载影响；更换机器请重新采样，不直接把此表当作 CI SLA。
- 尚未发布全量 Webpack 冷构建、Lighthouse/Core Web Vitals、CI 并行墙钟时间与竞品同场景对比；这些项目在有统一协议和原始记录前保持“未采集”，不写入对外结论。
- 生产构建体积以 [`config/bundle-budget.json`](../../config/bundle-budget.json) 与 `pnpm run check:bundle-budget` 为准；预算是原始字节上限，不是 gzip 体积。

## 兼容性验证

| 环境                            | 验证结果                                                                                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node `22.24.0` + pnpm `11.29.1` | `pnpm-lock.yaml` 在 `--frozen-lockfile` 下校验通过；`typecheck`、`check:docs`、`check:scripts`、`check:deployment-config`、`check:project-contracts` 通过；API 测试 104 个、InteractiveBook Jest 128 个、开发探针测试 8 个通过 |
| Node `22.24.0`                  | 企业 SQLite 迁移（`server/src/enterprise/db-admin.mjs migrate`）与本地 API 启动正常；`node:sqlite` 会输出 ExperimentalWarning，不影响功能                                                                                      |
| Node `24.19.0` + pnpm `12.16.1` | 全量格式检查、Markdown 检查、Storybook 与文档检查通过                                                                                                                                                                          |

## 架构与门禁事实

- **不是单应用模板**：根目录通过 `project-registry` 管理 `showcase`、`admin`、`shell`、`project-a`、`project-b`；同一份源码可在 Vite 与 Webpack 间切换，支持 Module Federation 与独立项目预设。
- **业务模块有契约**：`packages/platform` 的模块注册表校验 `compatibility.application` 与契约版本；应用只装配版本兼容的模块，避免“复制页面再改”的隐式耦合。
- **权限与数据边界**：`packages/auth` 提供服务端授权决策与路由策略；`server/src/enterprise` 使用 Node 原生 TypeScript/SQLite（或 Vercel + PostgreSQL）实现租户隔离、会话、RBAC、持久化资源与同事务审计。
- **质量门禁可执行**：`pnpm run ci:quality` 聚合脚本、主题 token、Markdown、lint、别名、导入边界、路由契约、文档、i18n、workspace 包测试、类型检查、覆盖率、tooling 与 API 测试。
- **组件库可独立发布**：`@w.ui/wui-react@7.0.0` 提供 7 个分组入口（layout / animation / data-display / forms / media / visualization / editor），Storybook 与源码同目录维护，构建产物执行包契约、体积和冒烟检查。

## 复现协议

```bash
# 环境
node --version
pnpm --version

# 快速验证（已安装依赖后）
pnpm run check:scripts
pnpm run check:docs
pnpm run typecheck
pnpm run test:api
pnpm exec jest --config=tests/unit/config.cjs packages/wui-react/src/media/InteractiveBook --runInBand

# 完整质量门禁
pnpm run ci:quality

# Node/pnpm 兼容性检查（使用对应 Node/pnpm 运行）
pnpm install --frozen-lockfile --lockfile-only --ignore-scripts
pnpm run typecheck
pnpm run check:docs
pnpm run check:scripts
```

计数规则：

- 测试/规格文件：`git ls-files | grep -E '\.(test|spec)\.[cm]?[jt]sx?$' | wc -l`（当前 183）。
- Markdown 文档：`git ls-files '*.md' | wc -l`（当前 113）；其中 `check:docs` 校验的项目文档为 97 个。
- Storybook / 组件条目：`pnpm run check:stories` 输出（当前 160 个 UI 条目）。
- 根脚本与门禁：`pnpm run check:scripts` 与 [`package.json`](../../package.json) 的 `scripts.ci:quality`。

## 边界与不宣称事项

- 本项目是**面向企业场景的参考实现/底座**，目前没有公开的生产企业客户案例、第三方安全审计或 SLA；正在通过[设计伙伴计划](./DESIGN_PARTNER.md)寻找真实项目试点。
- 公开在线预览是**只读、虚构数据**；本地演示中的写操作使用本地 SQLite 或浏览器演示 Provider，不代表生产业务数据。
- 企业 API 的 SQLite 方案面向单实例持久卷部署；Vercel + PostgreSQL 路径有独立迁移与限制。上线仍需要团队配置自己的身份、权限、数据、密钥与 HTTPS/CORS 部署。
- 组件库包含可选 peer 依赖与按需加载分组，不把展示应用中所有实验性页面都当作 npm 公开 API。
- 比较类结论（例如与其它后台模板的构建速度、迁移成本、长期缺陷率）必须使用同一业务场景、同一机器和原始日志复测后再发布。

## English summary

Pro React Admin is an enterprise-oriented, pluggable React frontend foundation with verifiable boundaries rather than a feature-count admin template. At the 2026-12-20 snapshot: 21 pnpm workspace projects, 15 public UI components across 7 groups, 160 Storybook UI entries, 183 test/spec files, 106 root scripts, 18 `ci:quality` gates, and 93 route policies. It supports Node.js >=22.22.2 and pnpm >=11, with Vite and Webpack as first-class build tools. Measurements above are single-machine local samples and are not cross-framework benchmarks or production SLAs. See the [design partner program](./DESIGN_PARTNER.md) and [3-minute demo script](./DEMO_SCRIPT_3MIN.md).
