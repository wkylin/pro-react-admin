# 本机配置备份与换机

`*.local`、本地 SQLite 和 Vercel 关联目录已被 Git 忽略。`git clone` 或 `git pull` 不会带走这些文件。换 Mac 前单独打包，不要提交到仓库，也不要发到聊天或邮件正文。

## 要带走的内容

| 路径 | 作用 |
| --- | --- |
| `.env.development.local` | 本地开发密钥和演示开关 |
| `.env.enterprise.postgres.local` | 线上 Neon 的 `DATABASE_URL` 和 `ENTERPRISE_TOTP_KEY` |
| `.env.production.local` | 生产构建覆盖，含上传凭据 |
| `.env.local` | 本机 Vercel OIDC token |
| `apps/admin-api-vercel/.env.local` | API 项目的 Vercel OIDC token |
| `api/data/` | 本地 SQLite 演示库和 `enterprise-demo-totp.key` |
| `.vercel/`、`apps/admin-api-vercel/.vercel/` | Vercel 项目关联 |

仓库里可提交的是 `.env`、`.env.production` 和各个 `*.example` 模板。线上 Neon 数据在云端，不依赖这台电脑。

线上库连接字段见 [DBeaver 连接 Neon](../deployment/DBEAVER_NEON_CONNECTION.md)。密码只从 `DATABASE_URL` 或 Vercel / Neon 控制台读取。

## 企业账号

### 线上 Neon

换机前，请在管理后台核对租户、管理员、角色和登录验证器绑定情况，确保换机后仍能登录。账号清单和恢复信息请保存在受控的密码管理器中。

### 本机 SQLite 演示库

默认库是 `api/data/enterprise-demo.sqlite`。登录页只保证下面这一组初始凭据：

| 租户 | 邮箱 | 名称 | 角色 | 状态 | 密码 |
| --- | --- | --- | --- | --- | --- |
| `demo` | `admin@demo.local` | Demo Administrator | `tenant-admin` | active | `DemoAdmin123!`，若已改过则用新密码 |

同一库里还有后来操作留下的成员，全新库不会自动重建：

| 邮箱 | 名称 | 角色 | 状态 |
| --- | --- | --- | --- |
| `reviewer@demo.local` | Reset Reviewer | `tenant-admin` | active |
| `hidden@demo.local` | Hidden Email | `crm_hidden` | active |
| `invitee.offboard@demo.local` | 验证离职受邀人 | `crm_hidden` | disabled |

这些额外账号的密码不在仓库中。`enterprise-demo-5201.sqlite` 是另一份实例库，目前只有 `demo` / `admin@demo.local`。

## `ENTERPRISE_TOTP_KEY`

这是 API 用来加密登录验证器密钥的服务端主密钥，不是登录密码，也不是手机上的 6 位动态码。格式必须是 64 位十六进制。生成：

```bash
openssl rand -hex 32
```

库里已有验证器绑定时，缺失或换错这把密钥会使 API 拒绝启动。数据库备份不能代替它。当前若还没有绑定记录，可以直接换成新密钥；已有绑定时，把旧密钥放到 `ENTERPRISE_TOTP_KEY_PREVIOUS`，新密钥放到 `ENTERPRISE_TOTP_KEY`，等已绑定账号完成重加密后再去掉旧密钥。

本地文件和 Vercel 项目 `pro-react-admin-enterprise-api` 的同名环境变量要一起改。Vercel 改完后重新部署 API。

## macOS 打包

在旧电脑的仓库根目录执行。不存在的路径会自动跳过：

```bash
files=()
for f in \
  .env.local \
  .env.development.local \
  .env.production.local \
  .env.enterprise.postgres.local \
  .env.enterprise.production.local \
  apps/admin-api-vercel/.env.local \
  api/data \
  .vercel \
  apps/admin-api-vercel/.vercel
do
  [ -e "$f" ] && files+=("$f")
done
tar -czf ~/Desktop/pro-react-admin-local-secrets.tgz "${files[@]}"
chmod 600 ~/Desktop/pro-react-admin-local-secrets.tgz
```

用 U 盘、Time Machine 或密码管理器附件带到新电脑。不要把压缩包放进仓库。

新电脑克隆仓库后，在仓库根目录解压：

```bash
tar -xzf ~/Desktop/pro-react-admin-local-secrets.tgz
chmod 600 .env.local .env.development.local .env.production.local .env.enterprise.postgres.local
pnpm install --frozen-lockfile
pnpm run api:pg status
```

`api:pg status` 能读到 schema 版本，说明 Neon 连接已恢复。本地演示库若未打包，启动 admin-api 时会重建，但旧账号和审批记录不会回来。

## 文件丢失后

可从控制台补回的：Neon / Vercel 的数据库 URL、Vercel 上的助手和 Tavily 密钥、重新 `vercel link` 得到的 `.vercel/`。

不能从数据库读回的：企业登录密码。库里只有哈希。公开演示账号除外，其余账号要靠自己保存的密码，或由另一名管理员走密码重置。

不能随便重生成的：已有验证器绑定时的 `ENTERPRISE_TOTP_KEY`。
