# 企业销售工作区

销售工作区是内置 Enterprise 应用的业务模块，在真实 Enterprise API 模式下提供租户隔离的客户、沟通跟进和商机流程。`REACT_APP_USE_MOCK=true` 的演示构建不装配生产销售页面。由 `--preset enterprise` 生成的项目包含组织管理模块，业务模块可由项目团队独立注册。展示应用现有的[内存 CRM 演示](./CRM_DEMO.md)仍独立保留。

## 业务流程

- 在**销售管理 → 客户管理**按公司、联系人、邮箱或电话搜索，分页浏览并创建或更新客户。持有 `crm:import` / `crm:export` 的成员可导入或导出客户。租户中存在其他可审批成员时，导入和导出先进入访问审批页；申请人不能审批自己的申请。批准后导入直接执行，导出则由申请人再次点击导出。没有独立审批人时操作直接执行，不应将它视为强制双人审批。
- 从客户详情记录沟通方式、纪要和下次跟进日期，查看跟进时间线、联系人、跟进任务、客户关系和关联商机，并可合并重复客户。
- 在商机工作区搜索、筛选和分页；创建商机时关联客户和金额/预期成交日期。
- 商机按“发现 → 方案 → 谈判 → 赢单”前进，也可记录丢单原因。赢单与客户状态更新在同一事务中。阶段仍可直接推进；也可提交独立审批，批准后再生效。客户邮箱、电话和商机金额默认随 `crm:read` 可见，可用 `deny:crm:email`、`deny:crm:phone`、`deny:crm:amount` 隐藏。
- 工作台汇总客户数、在跟商机数、在跟金额和赢单金额。成员新增/更新业务权限需要在角色中同时授予 `crm:read` 与 `crm:create` 或 `crm:update`。

客户、跟进、商机和审计保存在当前租户数据库。成员能否读取客户还受角色权限和记录范围约束。商机推进包含预期阶段，陈旧操作返回冲突，不会跳过阶段。

## 客户关系和导入导出

- 客户详情显示主要联系人，也可新增其他联系人；编辑客户的联系人、邮箱或电话会同步主要联系人。当前界面没有修改、删除或重新指定主要联系人的功能。
- 跟进任务可指定标题和截止日期，创建后可标为完成；界面创建的任务默认归当前成员。客户关系可指定伙伴、子公司、引荐或其他类型，不能关联自身。
- 从客户详情将当前客户合并到所选目标时，跟进、商机、联系人、任务和关系转移到目标；原客户不再显示在普通列表。原客户联系人转为非主要联系人，重复关系和自关联会清理。合并前请确认目标，当前界面没有撤销合并功能。
- 导入框按每行 `公司,联系人,邮箱,电话` 解析，前三项必填，电话可省略；这是简单逗号分隔文本，不支持包含逗号或换行的引号转义。每次最多 200 行，导入客户的负责人为申请人。
- 导出下载 `customers.json`，由服务端按成员当前客户范围过滤后按公司和 ID 排序，返回最多 5000 条未合并客户；不使用页面当前筛选条件。邮箱和电话会按字段权限隐藏。审批通过后实际下载时重新应用当前范围。需更多数据时不要把单次导出当成完整备份。

客户、跟进和商机的常规列表按角色范围过滤；同部门只比较成员当前部门，不包含下级部门。联系人、任务、客户关系、合并及导出也会应用客户记录范围。关系的两端都须在范围内；合并时，源和目标客户以及受影响的客户关系、商机也须在相应范围内，否则整次操作失败。联系人、任务、关系的读取仍共用 `crm:read`，没有独立的细分读取权限。

邮箱和电话字段权限同时控制返回值与客户列表的搜索字段。被隐藏的邮箱或电话不参与当前成员的搜索匹配或结果总数；公司、联系人及该成员获准查看的字段仍可搜索。

## API

`/api/admin/crm/customers`、`/follow-ups` 与 `/opportunities` 列表支持服务端分页和搜索。客户按 `company`、`contact`、`email`、`phone` 搜索；跟进按内容或公司搜索；商机按标题或公司搜索。可选状态、负责人、客户 ID 和阶段过滤器会在服务端校验。商机列表同时返回当前过滤范围的开放/赢单汇总。

| 方法 | 路径 | 作用 |
| --------- | ---------------------------------------- | --------------------------------------------------------- |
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

SQLite 新 schema 为 v15，既有数据库不会随 API 启动自动升级。上线前必须按[SQLite 备份与恢复说明](../operations/ENTERPRISE.md#sqlite-迁移备份与恢复)先做并验证独立备份，再在离线维护窗口运行 `pnpm run api:db migrate`，校验后启动对应新版本。保留升级前产物、备份与回退窗口。Vercel + Neon API 使用版本化 PostgreSQL schema v12。先在隔离数据库通过迁移与业务回归，再按 [Neon 发布指南](../deployment/VERCEL_NEON_ENTERPRISE.md)发布。生产库状态需要运维检查，不会由此次代码任务迁移。

## 验证

- API 单测与 SQLite 回归：`pnpm run test:api`
- 真实 Enterprise 前端：`BUILD_TOOL=webpack REACT_APP_USE_MOCK=false pnpm --filter @pro-react-admin/admin build -- --stats`
- 本机隔离 SQLite 浏览器全流程：`pnpm run test:e2e:enterprise:api`
- PostgreSQL 两连接并发审批只在隔离的 PostgreSQL 17 CI 容器中运行
- `pnpm run typecheck`、`pnpm run typecheck:api`、`pnpm run check:route-contract`、`pnpm run check:i18n`

这些测试不连接生产数据库。部署前还需在目标环境验证浏览器流程、告警和恢复目标。
