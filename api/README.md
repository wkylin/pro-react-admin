# 默认站点 OAuth 与本地演示库目录

根目录 `api/` 不是后台 API 应用。可独立启动的企业 API 是 `apps/admin-api`，Vercel 企业部署入口是 `apps/admin-api-vercel`。

这个目录只保留两类内容：

- `api/github.js`：默认站点的 Vercel GitHub 演示登录 Function。Vercel 约定 Functions 放在项目根的 `api/`，因此这个文件不能改名或挪走。
- `api/data/`：本地和企业演示使用的 SQLite 文件目录，由 `admin-api` 启动器读写。该目录被 Git 忽略。

领域规则、租户授权、审计事务和数据库适配器在 `server/src/`。本地启动：

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/admin dev
```

完整接口见[API 文档](../docs/operations/API.md)。默认站点 GitHub 登录见[Vercel GitHub 登录](../docs/deployment/VERCEL_GITHUB_LOGIN.md)。
