# 企业销售工作区

销售工作区是内置 Enterprise 应用的业务模块，在真实 Enterprise API 模式下提供租户隔离的客户、沟通跟进和商机流程。`REACT_APP_USE_MOCK=true` 的演示构建不装配生产销售页面。由 `--preset enterprise` 生成的项目包含组织管理模块，业务模块可由项目团队独立注册。展示应用现有的[内存 CRM 演示](./CRM_DEMO.md)仍独立保留。

## 业务流程

- 在**销售管理 → 客户管理**按公司、联系人、邮箱或电话搜索，分页浏览并创建或更新客户。持有 `crm:import` / `crm:export` 的成员可导入或导出客户。组织里另有独立审批人时，导入和导出会先进入访问审批页；申请人不能审批自己的申请。批准后的导出由申请人再下载一次。客户列表不再把当前页的邮箱和电话直接导出到浏览器。
- 从客户详情记录沟通方式、纪要和下次跟进日期，查看跟进时间线、联系人、跟进任务、客户关系和关联商机，并可合并重复客户。
- 在商机工作区搜索、筛选和分页；创建商机时关联客户和金额/预期成交日期。
- 商机按“发现 → 方案 → 谈判 → 赢单”前进，也可记录丢单原因。赢单与客户状态更新在同一事务中。阶段仍可直接推进；也可提交独立审批，批准后再生效。客户邮箱、电话和商机金额默认随 `crm:read` 可见，可用 `deny:crm:email`、`deny:crm:phone`、`deny:crm:amount` 隐藏。
- 工作台汇总客户数、在跟商机数、在跟金额和赢单金额。成员新增/更新业务权限需要在角色中同时授予 `crm:read` 与 `crm:create` 或 `crm:update`。

客户、跟进、商机和审计均保存在当前租户数据库，不写入浏览器存储。成员创建的客户可由同租户内其他获授权成员读取。商机推进包含预期阶段，陈旧操作返回冲突，不会跳过阶段。记录和审计在同一服务端事务中提交。

## API

`/api/admin/crm/customers`、`/follow-ups` 与 `/opportunities` 列表支持服务端分页和搜索。客户按 `company`、`contact`、`email` 搜索；跟进按内容或公司搜索；商机按标题或公司搜索。可选状态、负责人、客户 ID 和阶段过滤器会在服务端校验。商机列表同时返回当前过滤范围的开放/赢单汇总。

| 方法 | 路径 | 作用 |
|---|---|---|
| GET/POST | `/api/admin/crm/customers` | 列表和创建客户 |
| GET/PATCH | `/api/admin/crm/customers/:id` | 查看或更新客户资料 |
| GET/POST | `/api/admin/crm/follow-ups` | 查询或记录跟进 |
| GET/POST | `/api/admin/crm/opportunities` | 查询或创建商机 |
| GET/PATCH | `/api/admin/crm/opportunities/:id` | 查看或推进商机 |
| GET | `/api/admin/crm/customers/export` | 导出客户，需 `crm:export`；有独立审批人时先返回待审批申请 |
| POST | `/api/admin/crm/customers/import` | 导入客户，需 `crm:import`；有独立审批人时返回 202 待审批 |
| GET | `/api/admin/crm/transfers` | 查看导入导出申请 |
| POST | `/api/admin/crm/transfers/:id/decision` | 审批导入导出，需 `access:approve` |
| POST | `/api/admin/crm/customers/merge` | 合并重复客户 |
| GET/POST | `/api/admin/crm/customers/:id/contacts` | 查看或添加联系人 |
| GET/POST | `/api/admin/crm/customers/:id/tasks` | 查看或添加跟进任务 |
| POST | `/api/admin/crm/tasks/:id/complete` | 完成跟进任务 |
| GET/POST | `/api/admin/crm/customers/:id/relations` | 查看或添加客户关系 |

企业 API 仍由服务端重新读取会话、租户和角色。客户端权限只控制导航与控件呈现，不替代服务端授权。跟进记录和商机不能跨租户关联客户。

## 数据库升级

SQLite 新 schema 为 v14，既有数据库不会随 API 启动自动升级。上线前必须按[SQLite 备份与恢复说明](../operations/ENTERPRISE.md#sqlite-迁移备份与恢复)先做并验证独立备份，再在离线维护窗口运行 `pnpm run api:db migrate`，校验后启动对应新版本。保留升级前产物、备份与回退窗口。Vercel + Neon API 使用版本化 PostgreSQL schema v11。先在隔离数据库通过迁移与业务回归，再按 [Neon 发布指南](../deployment/VERCEL_NEON_ENTERPRISE.md)发布。生产库状态需要运维检查，不会由此次代码任务迁移。

## 验证

- API 单测与 SQLite 回归：`pnpm run test:api`
- 真实 Enterprise 前端：`BUILD_TOOL=webpack REACT_APP_USE_MOCK=false pnpm --filter @pro-react-admin/admin build -- --stats`
- 本机隔离 SQLite 浏览器全流程：`pnpm run test:e2e:enterprise:api`
- PostgreSQL 两连接并发审批只在隔离的 PostgreSQL 17 CI 容器中运行
- `pnpm run typecheck`、`pnpm run typecheck:api`、`pnpm run check:route-contract`、`pnpm run check:i18n`

这些测试不连接生产数据库。部署前还需在目标环境验证浏览器流程、告警和恢复目标。
