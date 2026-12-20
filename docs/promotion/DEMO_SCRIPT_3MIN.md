# 3 分钟演示脚本（企业场景主线）

目标：在 **3 分钟内**让技术负责人相信三件事：**边界可管控、交付能落地、不是空壳参考实现**。不逐个浏览 150 个菜单，不承诺尚未验证的生产案例。

成片（2026-12-20 录制）：[WebM](../media/demo-walkthrough-3min.webm) / [MP4](../media/demo-walkthrough-3min.mp4)（1280×800、25fps、180 秒、无旁白；画面带中文字幕）· [中文 VTT](../media/demo-walkthrough-3min.zh.vtt) / [English VTT](../media/demo-walkthrough-3min.en.vtt)。

## 演示前准备

1. 环境：Node.js `>=22.22.2`、pnpm `>=11`（见[快速上手](../development/GETTING_STARTED.md)）。
2. 本地全栈（推荐，能展示真实 API）：

   ```bash
   pnpm install --frozen-lockfile
   pnpm --filter @pro-react-admin/admin-api dev
   # 另一个终端
   pnpm --filter @pro-react-admin/showcase dev
   ```

   打开终端打印的 `/#/signin`，使用本地演示账号登录，完成滑块验证；首次启动 API 会自动创建本地 SQLite 演示租户。

3. 如果只需要看前端：运行 `pnpm --filter @pro-react-admin/showcase dev`。此时不启动 API，开发埋点会自动跳过；企业 API、埋点看板和需要服务端的功能不可用。
4. 提前打开这些标签页：
   - 公开只读访问管理预览：`/#/preview/access`
   - 已登录本地后台：`/#/demo`、`/#/patterns/requests`、`/#/patterns/crm`、`/#/svg-viewer`
   - [Storybook 在线版](https://wkylin.github.io/pro-react-admin/storybook/) 或本地 Storybook
   - 终端预备一条命令：`pnpm run project:create demo-app --preset enterprise --dry-run`
5. 关闭调试工具和包含真实账号、密钥的终端窗口，只保留展示用终端与浏览器。

## 分镜与口播

| 时间      | 画面与操作                                                                                                                                              | 口播（中文）                                                                                                                                                                                           | 目的                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| 0:00–0:20 | 停在 `/#/demo` 或 `/#/overview`，展示标题与“为什么不是又一个 Admin 模板”三条主线                                                                        | “这是 Pro React Admin，一个面向企业团队的可插拔 React 前端底座。它不拼页面数量，重点是架构边界、工程门禁和能跑通的参考实现。”                                                                          | 建立差异化定位，避免被当成普通模板            |
| 0:20–0:55 | 打开公开只读预览 `/#/preview/access`：搜索成员、切换审批、打开审计记录                                                                                  | “先看最容易踩坑的部分：成员权限、审批和审计。这里是免登录只读预览，数据是虚构的；本地 Enterprise 预设使用真实 API、租户隔离和服务端事务审计。”                                                         | 用可体验的界面证明权限与审计不是静态 mock     |
| 0:55–1:35 | 切到 `/#/patterns/requests`：展示列表 → 新建 → 结果页 → 详情 → 回到列表；再打开 `/#/patterns/crm` 展示客户与商机工作区                                  | “业务页面模板把查询表格、表单、详情和结果页串成同一条记录流，源码、Provider、权限策略和测试都在同目录。CRM 演示进一步展示模块化工作区如何组织数据边界。”                                               | 证明有可复用的业务页面与模块，而不是孤立 Demo |
| 1:35–2:15 | 打开 `/#/svg-viewer`：切换架构视图；切到终端执行 `pnpm run project:create demo-app --preset enterprise --dry-run`，再展示 `pnpm run check:scripts` 输出 | “左侧是项目入口、权限数据链和构建交付。新项目通过脚手架生成，不是复制整个仓库。项目注册表、模块兼容契约、路由和导入边界都有脚本检查；同一份源码支持 Vite 和 Webpack，质量门禁统一在 `ci:quality` 里。” | 展示可验证的工程治理与交付链路                |
| 2:15–2:45 | 打开 Storybook（或 `/#/component-playground`），展示组件总览与一个有辨识度的组件（例如 InteractiveBook 或表单/数据展示组件）                            | “组件库独立成包，15 个公开组件、7 个分组，160 个 Storybook 条目；每个组件都有同目录源码、stories 和文档。业务项目可以只装需要的分组，不必把整个后台一起带走。”                                         | 展示组件资产与可复用性                        |
| 2:45–3:00 | 切到工程事实页或 README 首屏，停留 3 秒                                                                                                                 | “完整的事实和复现命令在 Engineering Facts，3 分钟演示脚本和设计伙伴计划也在仓库里。如果你想用真实内部系统验证它，欢迎加入第一批设计伙伴。”                                                             | 明确 CTA，不要求点赞或 star                   |

## 可选补充（时间允许才加）

- 想强调“真实前后端贯通”时，打开本地 `/#/ai-workbench` 或 `/#/tracking`，说明 API 与前端在同一开发代理下；不要展示真实密钥或线上账号。
- 想强调“质量门禁”时，终端只运行 `pnpm run check:scripts` 或 `pnpm run check:docs`，避免在现场跑全量 `ci:quality` 超时。
- 想强调“双构建”时，只用 [`docs/development/BUILD.md`](../development/BUILD.md) 里的命令口头说明，不在三分钟内切换构建器重跑。

## 录制与验收清单

- [ ] 分辨率 1280×800 或 1440×900，语言固定为中文（或英文），浏览器缩放 100%。
- [ ] 画面明确标注“公开预览：只读虚构数据”或“本地演示：会话数据”，不把本地写操作说成公开在线写入。
- [ ] 没有展示 `.env.development.local`、令牌、真实邮箱、真实客户数据或开发者工具。
- [ ] 操作结果与口播一致；公开站点未部署最新版本时，使用本地录屏并明确说明。
- [ ] 最后 5 秒保留仓库地址、演示脚本和设计伙伴计划入口，不要求点赞/Star。

## English outline

- **0:00–0:20** Positioning: an enterprise-oriented, pluggable React frontend foundation — contracts, quality gates, and working reference implementations, not another feature-count admin template.
- **0:20–0:55** Access governance: search fictional members, browse approvals and audit events in the read-only preview; mention tenant auth, server authorization, and transactional audit in the local Enterprise preset.
- **0:55–1:35** Business page patterns and CRM: list → form → result → detail → back to list, then the modular customer workspace; source, Provider, permission policy, and tests live beside the UI.
- **1:35–2:15** Engineering foundation: architecture map plus `project:create --preset enterprise --dry-run` and `check:scripts`; highlight Vite/Webpack parity, module compatibility contracts, import boundaries, and `ci:quality` gates.
- **2:15–2:45** Component library and Storybook: 15 public components, 7 groups, 160 UI entries with co-located source/stories/docs.
- **2:45–3:00** CTA: public preview, [engineering facts](./ENGINEERING_FACTS.md), [3-minute script](./DEMO_SCRIPT_3MIN.md), and the [design partner program](./DESIGN_PARTNER.md).
