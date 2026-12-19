# 可插拔应用、公共组件与命名规范 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把公共组件、可发布组件库和 Storybook 从根项目拆出，规范应用命名，并让 `apps/` 下每个应用都能单独安装、启动和构建。

**Architecture:** 三层公共包：`@w.ui/wui-react` 保持已发布通用 UI；`@pro-react-admin/business-ui` 承接跨应用后台页面控件；`@pro-react-admin/app-shell` 承接启动与后台布局。应用是组合根，通过包公开接口接入。命名切片先改目录和包名；独立脚本在应用能自己启动后再删根命令。

**Tech Stack:** pnpm workspace 12.16.1、Node >=24.15.0 <25、React 19、Vite 8、Webpack 5、Storybook、Jest、Node test runner。

**Spec:** `docs/superpowers/specs/2026-12-19-pluggable-apps-design.md`

## Global Constraints

- 每个前端和后端应用有自己的 `package.json` 依赖、脚本、类型检查和构建入口。
- 共享启动壳、布局、主题接入进入 `@pro-react-admin/app-shell`。
- 可发布通用 UI 继续由 `@w.ui/wui-react` 提供，已发布包名和子路径保持不变。
- 跨应用后台页面控件进入 `@pro-react-admin/business-ui`。
- Storybook 进入 `apps/docs`，预览公共组件，不再注入根项目业务 store。
- 应用目录、包名、脚本名能直接看出产品职责。
- 租户鉴权、审计事务和 API 契约保持不变。
- 保留旧端口、Remote 名称和环境变量：`projectA` / `projectB`、`8081` / `8082`、`MFE_PROJECTA_URL` / `MFE_PROJECTB_URL`。
- 不保留 `apps/api`、`apps/enterprise-api` 兼容目录。
- 去掉根目录启动和构建应用的命令。应用只通过自己的脚本启动和构建。
- `project-a` 单独启动时只跑自己的 Remote 页面，不再复用 showcase 整站路由。
- showcase 不再提供组织管理、用户协议和隐私政策；这些只留在 admin。
- 共享包不能导入 `apps/`。应用之间不能互相导入实现文件。
- 目录迁移期间不改租户鉴权、审计事务和 API 契约。
- 用户未要求提交时，不创建 git commit。
- 每一步都要能单独启动相关应用。admin 继续提供组织管理、协议页和隐私页。

## Review Focus

- 旧目录 `apps/api`、`apps/enterprise-api`、`apps/projectA`、`apps/projectB` 删除后，脚本、CI、Vercel 根目录和导入边界若仍指向旧路径，部署和检查会直接失败。Task 1 用路径存在性测试和边界检查钉住。
- Remote 运行时名仍是 `projectA` / `projectB`，注册表项目键改成 `project-a` / `project-b` 后，若校验仍要求 `projects[remote.name]`，微前端启动会失败。Task 1 用 registry 测试钉住。
- showcase 去掉 `/administration/users` 后，首页、演示页、访问预览和登录回跳若仍指向旧地址，用户会进 404。Task 5 改这些入口，且不做兼容跳转。
- `project-a` 单独打开若仍重导出 showcase 路由，会看到展示站 overview。Task 4 用独立路由测试钉住。
- 根 `pnpm start` 删除后，若某个应用还没有自己的 `dev` 脚本，该应用无法启动。Task 6 在删除根命令前先给每个应用补齐脚本并实际启动。

## Implementation rulings locked by this plan

- 设计第 1 步写了删除根启动命令，第 6 步也写了同一件事。约束要求每一步都能启动相关应用。根 `start` / `start:enterprise` / `PROJECT=` / `project:dev` 留到 Task 6，等各应用有自己的脚本后再删。
- 注册表项目键改为应用名：`showcase`、`admin`、`shell`、`project-a`、`project-b`。Remote `name` 仍为 `projectA` / `projectB`，新增 `project` 字段指向注册表键。
- 构建输出目录本轮保持 `dist`、`dist-enterprise`、`dist-projectA`、`dist-projectB`、`dist-shell`，避免 CI 产物路径一起改。
- 根 `api/github.js` 仍是默认站点 OAuth Function；`api/axios` 仍是浏览器客户端。删除的是 `api/server.js` 启动入口和 `api/github-demo.cjs` 转发。
- 各应用独立启动默认用 Vite，与 `apps/starter` 一致。
- 本计划执行中不创建 git commit。

---

### Task 1: 落地命名并删除旧目录

**Files:**

- Move: `apps/api` → `apps/admin-api`
- Move: `apps/enterprise-api` → `apps/admin-api-vercel`
- Move: `apps/projectA` → `apps/project-a`
- Move: `apps/projectB` → `apps/project-b`
- Modify: `pnpm-workspace.yaml`, `apps/admin-api/package.json`, `apps/admin-api-vercel/package.json`, `apps/admin-api-vercel/api/[...path].ts`, `apps/admin-api-vercel/api/resource-stream.ts`, `apps/admin-api-vercel/scripts/prepare.mjs`, `apps/admin-api-vercel/tsconfig.json`
- Modify: `src/projects/registry.json`, `config/project-registry.mjs`, `scripts/project-registry.test.mjs`
- Modify: `package.json` lint/test/api 路径，`scripts/check-import-boundaries.mjs`, `scripts/dev-tracking.mjs`, `scripts/enterprise-demo.mjs`, `scripts/enterprise-demo.test.mjs`, `api/package.json`
- Delete: `api/server.js`, `api/github-demo.cjs`
- Modify: CI、部署文档、架构文档、showcase/project-b 中的目录展示文案、`scripts/hardcoded-copy-baseline.json`
- Test: `scripts/project-registry.test.mjs`, `scripts/naming-layout.test.mjs`


**Interfaces:**

- Consumes: 当前目录 `apps/api`、`apps/enterprise-api`、`apps/projectA`、`apps/projectB`；registry 键 `default`、`enterprise`、`projectA`、`projectB`。
- Produces: 包 `@pro-react-admin/admin-api`、`@pro-react-admin/admin-api-vercel`、`@pro-react-admin/project-a`、`@pro-react-admin/project-b`。`resolveProject('admin-api')` 不存在；前端注册表键为 `showcase`、`admin`、`shell`、`project-a`、`project-b`。`resolveProject()` 默认名改为 `showcase`。Remote 记录为 `{ name: 'projectA', project: 'project-a', devPort: 8081, envKey: 'MFE_PROJECTA_URL' }` 与 projectB 对应项。`apps/admin-api-vercel` 的 Function 从 `../../admin-api/src/bootstrap/vercel.ts` 和 `../../admin-api/src/transport/vercel/resource-stream.ts` 再导出。


- [ ] **Step 1: Write the failing naming and registry tests**

Create `scripts/naming-layout.test.mjs`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('canonical app directories exist and legacy directories are gone', () => {
  for (const dir of ['apps/admin-api', 'apps/admin-api-vercel', 'apps/project-a', 'apps/project-b']) {
    assert.equal(fs.existsSync(path.join(root, dir)), true, dir)
  }
  for (const dir of ['apps/api', 'apps/enterprise-api', 'apps/projectA', 'apps/projectB', 'api/server.js']) {
    assert.equal(fs.existsSync(path.join(root, dir)), false, dir)
  }
})
```

In `scripts/project-registry.test.mjs`, change built-in expectations so `resolveProject('project-a')` reads `apps/project-a/src`, `resolveProject('showcase')` is the default frontend, and `createBuildPlan('mfe-build', 'project-a')` still emits `PUBLIC_URL=/projectA/` with remote name `projectA`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test scripts/naming-layout.test.mjs scripts/project-registry.test.mjs`
Expected: FAIL because `apps/admin-api` does not exist and registry still uses `projectA` / `default`.

- [ ] **Step 3: Move directories and rewrite package names**

Use `git mv` for the four app directories. Set:

- `apps/admin-api/package.json` name `@pro-react-admin/admin-api`
- `apps/admin-api-vercel/package.json` name `@pro-react-admin/admin-api-vercel`，依赖 `"@pro-react-admin/admin-api": "workspace:*"`，去掉 `"api": "workspace:*"`
- `apps/project-a/package.json` 与 `apps/project-b/package.json` 保持现有包名 `@pro-react-admin/project-a` / `@pro-react-admin/project-b`
- `pnpm-workspace.yaml` 成员改为 `apps/admin-api`、`apps/admin-api-vercel`、`apps/project-a`、`apps/project-b`；根 `api` 可暂留，但去掉 `start` / `dev` / `server` 脚本

`apps/admin-api-vercel/api/[...path].ts`:

```ts
export { default } from '../../admin-api/src/bootstrap/vercel.ts'
```

`apps/admin-api-vercel/api/resource-stream.ts`:

```ts
export { default } from '../../admin-api/src/transport/vercel/resource-stream.ts'
```

- [ ] **Step 4: Update registry, remaining root start commands, scripts, CI, and docs**

Registry projects:

```json
{
  "showcase": { "sourceRoot": "apps/showcase/src", "entry": "index.tsx", "routers": "app/routing", "output": "dist" },
  "project-a": { "sourceRoot": "apps/project-a/src", "entry": "index.tsx", "routers": "routers", "mfeExpose": "mfe/App.tsx", "output": "dist-projectA" },
  "project-b": { "sourceRoot": "apps/project-b/src", "entry": "index.tsx", "routers": "routers", "mfeExpose": "mfe/App.tsx", "output": "dist-projectB" },
  "shell": { "sourceRoot": "apps/shell/src", "entry": "index.tsx", "routers": "routers", "output": "dist-shell", "mfeHost": true },
  "admin": { "sourceRoot": "apps/admin/src", "entry": "index.tsx", "routers": "routers", "output": "dist-enterprise", "authentication": "enterprise" }
}
```

`config/project-registry.mjs`: 默认项目改为 `showcase`；项目名正则保持 `^[A-Za-z][A-Za-z0-9_-]*$`；Remote 校验改为 `registry.projects[remote.project ?? remote.name]?.mfeExpose`。`createBuildPlan` 查找 remote 时用 `remote.project === name || remote.name === name`。

仍保留到 Task 6 的根启动命令改为新键：`PROJECT=admin`、`project:dev project-a`、`project:dev showcase`。`scripts/dev-tracking.mjs` 改为启动 `apps/admin-api` 的 `dev` 脚本，不再执行 `api/server.js`。

把所有 lint、Jest、stylelint、prettier、eslint、import-boundary、hardcoded-copy、component-catalog、storybook props 路径从 `apps/project-a` / `apps/project-b` / `apps/admin-api` / `apps/admin-api-vercel` 改到新目录。`test:api` 改为 `node --test api/*.test.mjs apps/admin-api/src/modules/github-demo/*.test.mjs server/enterprise/*.test.mjs`。把 `api/server.test.mjs` 迁到 `apps/admin-api` 并纳入该命令。

文档、CI job 显示名、Vercel Root Directory 说明改为 `apps/admin-api-vercel`。不保留旧目录转发。

- [ ] **Step 5: Refresh the lockfile and run naming checks**

Run: `pnpm install --no-frozen-lockfile --offline && node --test scripts/naming-layout.test.mjs scripts/project-registry.test.mjs && pnpm run check:project-registry && pnpm run check:import-boundaries && pnpm --filter @pro-react-admin/admin-api test`
Expected: PASS。仓库中不存在 `apps/api`、`apps/enterprise-api`。

---

### Task 2: 建立 business-ui 并迁入首批跨应用控件

**Files:**

- Create: `packages/business-ui/package.json`, `packages/business-ui/tsconfig.json`, `packages/business-ui/src/index.ts`
- Move: `src/shared/ui/BusinessPage`, `src/shared/ui/FixTabPanel`, `src/shared/ui/ScrollProgressBar` → `packages/business-ui/src/`
- Modify: `pnpm-workspace.yaml`, admin 与 showcase 中所有 `@shared/ui/BusinessPage`、`@shared/ui/FixTabPanel`、`@shared/ui/ScrollProgressBar` 引用
- Modify: `src/shared/ui/index.ts` 改为从包再导出，直到 Task 8 删除兼容层
- Test: 现有 `ScrollProgressBar` 测试随文件迁到 `packages/business-ui`


**Interfaces:**

- Consumes: 当前 `BusinessPage`、`BusinessToolbar`、`FixTabPanel`、`ScrollProgressBar`、`ScrollArea` 的 props 与默认导出。
- Produces: `@pro-react-admin/business-ui` 公开导出同名组件和类型。admin 与 showcase 从该包导入。`business-ui` 不导入 `apps/` 或根 `src/app`。


- [ ] **Step 1: Write the failing package export test**

Create `packages/business-ui/src/index.test.mjs` that imports the package entry and asserts `BusinessPage`、`FixTabPanel`、`ScrollProgressBar` 是函数。此时包尚不存在，测试应失败。

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test packages/business-ui/src/index.test.mjs`
Expected: FAIL with module not found.

- [ ] **Step 3: Create the package and move the three components**

`packages/business-ui/package.json` 按 `@pro-react-admin/platform` 的 workspace 包形态：`name` `@pro-react-admin/business-ui`，`exports["."].source` 指向 `./src/index.ts`。把三个组件目录原样迁入，内部相对引用保持可解析。`FixTabPanel` 继续使用同包内的 `ScrollProgressBar`。

- [ ] **Step 4: Point admin and showcase imports at the package**

把 admin、showcase 中的 `@shared/ui/BusinessPage`、`@shared/ui/FixTabPanel` 改为 `@pro-react-admin/business-ui`。给这两个应用的依赖加上 `"@pro-react-admin/business-ui": "workspace:*"`。根应用在 Task 6 之前仍可通过 workspace 解析。

- [ ] **Step 5: Run package and consumer tests**

Run: `pnpm --filter @pro-react-admin/business-ui test && pnpm run test:jest -- ScrollProgressBar`
Expected: PASS。admin 与 showcase 源码不再从 `@shared/ui` 引用这三件控件。

---

### Task 3: 建立 app-shell，抽出启动和后台布局

**Files:**

- Create: `packages/app-shell/package.json`, `packages/app-shell/src/index.ts`, `packages/app-shell/src/bootstrap/*`, `packages/app-shell/src/layouts/*`
- Move: `src/app/bootstrap` 与 `src/app/layouts` 的实现进入该包；根路径可暂留再导出到 Task 8
- Modify: `apps/admin/src/index.tsx`, `apps/showcase/src/index.tsx` 从 `@pro-react-admin/app-shell` 接入
- Modify: shell、project-a、project-b 至少改为从该包接入 `renderApp`；布局可继续自备
- Test: `packages/app-shell/src/index.test.mjs`


**Interfaces:**

- Consumes: 现有 `renderApp(options)`、`Application`、`RemoteScope`、后台 `Layout`。
- Produces: `@pro-react-admin/app-shell` 导出 `renderApp`、`Application`、`RemoteScope`、`AdminLayout`。`admin` 与 `showcase` 使用 `AdminLayout`。`shell`、`project-a`、`project-b`、`starter` 可以继续用自己的布局。


- [ ] **Step 1: Write the failing app-shell export test**

Create `packages/app-shell/src/index.test.mjs` asserting the package exports `renderApp` and `AdminLayout`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test packages/app-shell/src/index.test.mjs`
Expected: FAIL with module not found.

- [ ] **Step 3: Create app-shell and move bootstrap plus admin layout**

包依赖 React、现有主题/i18n 接入所需的 workspace 包。`src/platform` 里尚未抽完的浏览器能力，本轮由 app-shell 公开再导出，应用不再通过根别名拿启动函数。不把整个 `src/platform` 搬进无 React 的 `packages/platform`。

- [ ] **Step 4: Wire admin and showcase to the shared admin layout**

`admin` 与 `showcase` 通过 props 或配置注入本应用路由表、菜单和产品名。不改登录、权限和审计行为。

- [ ] **Step 5: Run shell export test and start admin plus showcase**

Run: `node --test packages/app-shell/src/index.test.mjs`
Expected: PASS。随后用仍保留的根命令或应用脚本确认 admin 与 showcase 能打开后台布局。

---

### Task 4: project-a 单独启动只提供自己的 Remote 页面

**Files:**

- Modify: `apps/project-a/src/routers/index.tsx`, `apps/project-a/src/routers/authRouter.tsx`, `apps/project-a/src/index.tsx`
- Create: `apps/project-a/src/pages/RemoteHome.tsx`（渲染现有 `mfe/App.tsx` 内容）
- Test: `apps/project-a/src/routers/index.test.tsx`


**Interfaces:**

- Consumes: `apps/project-a/src/mfe/App.tsx` 的 Remote UI；端口 8081；Remote 名 `projectA`。
- Produces: 独立启动路由 `/` 渲染 ProjectA Remote 页面。不再 `export { default } from '@app/routing'`。


- [ ] **Step 1: Write the failing route test**

Assert `apps/project-a/src/routers/index.tsx` 不包含 `@app/routing`，且默认路由渲染 Remote 标题 `ProjectA (Remote)`。

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm run test:jest -- apps/project-a/src/routers/index.test.tsx`
Expected: FAIL because the router still re-exports showcase routing.

- [ ] **Step 3: Replace showcase re-exports with Remote-only routes**

独立入口使用 ProjectA 自己的 router。联邦暴露仍是 `mfe/App.tsx`。不改 Host 加载契约。

- [ ] **Step 4: Run the route test and open the standalone app**

Run: `pnpm run test:jest -- apps/project-a/src/routers/index.test.tsx`
Expected: PASS。浏览器打开独立 project-a 时看到 Remote 页面，而不是 showcase overview。

---

### Task 5: showcase 去掉组织管理、用户协议和隐私政策

**Files:**

- Delete: `apps/showcase/src/features/administration/**`, `apps/showcase/src/pages/terms/**`, `apps/showcase/src/pages/privacy/**`, `apps/showcase/src/app/routing/modules/administration.routes.tsx`
- Modify: `apps/showcase/src/app/routing/modules/auth.routes.tsx`, `apps/showcase/src/app/routing/config/publicRoutes.ts`, `apps/showcase/src/app/routing/config/lazyLoad.config.tsx`, `apps/showcase/src/pages/home/index.tsx`, `apps/showcase/src/pages/demo/index.tsx`, `apps/showcase/src/pages/accessPreview/index.tsx`, `apps/showcase/src/pages/signup/index.tsx`, `apps/showcase/src/pages/signin/landingRoute.test.ts`
- Modify: showcase 菜单与 `@admin` 兼容导出
- Test: landing route 测试、showcase 路由测试


**Interfaces:**

- Consumes: Task 3 之后的 showcase 壳；admin 仍保留 `/administration/*`、`/terms`、`/privacy`。
- Produces: showcase 路由表不含 administration、terms、privacy。登录成功默认进入 showcase 自己的首页 `/`。旧 `/administration/users` 不做跳转。


- [ ] **Step 1: Write the failing showcase scope tests**

Update `landingRoute.test.ts` so granted routes are showcase pages such as `/` and `/demo`，不再出现 `/administration/users`。Add a route-table assertion that showcase routes do not include `administration`、`terms`、`privacy`。

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm run test:jest -- landingRoute`
Expected: FAIL while showcase still lists `/administration/users`.

- [ ] **Step 3: Remove the three surfaces and retarget remaining links**

首页 `referenceRoute` 改为 showcase 现有页面，例如 `/preview/access` 或 `/demo`。演示页 `access` 场景改为指向该 showcase 页面。访问预览的登录回跳改为 showcase 自己的页面。注册页去掉 `#/terms` 与 `#/privacy` 链接。不添加旧地址 redirect。

- [ ] **Step 4: Run tests and browser-check showcase and admin**

Run: `pnpm run test:jest -- landingRoute`
Expected: PASS。浏览器中 showcase 无组织管理菜单，`/#/terms`、`/#/privacy`、`/#/administration/users` 不进入这些页面。admin 仍能打开组织管理、协议页和隐私页。

---

### Task 6: 给每个应用补齐独立脚本并删除根启动命令

**Files:**

- Modify: `apps/admin`、`apps/showcase`、`apps/shell`、`apps/project-a`、`apps/project-b`、`apps/admin-api`、`apps/docs` 的 `package.json`，并补 `vite.config.ts`、`tsconfig.json`、`index.html`（前端应用）
- Modify: 根 `package.json`，删除 `start`、`start:web`、`start:enterprise`、`start:enterprise:full`、`project:dev`、`project:build`、`dev`、`dev:webpack`、`dev:vite` 以及按项目启动/构建应用的同类命令
- Keep: 根目录安装、检查、测试命令
- Test: `scripts/app-scripts.test.mjs`


**Interfaces:**

- Consumes: Task 1 的包名；Task 3 的 app-shell；Task 4 的 project-a 路由。
- Produces: `pnpm --filter @pro-react-admin/admin dev`、`showcase dev`、`admin-api dev`、`project-a dev`、`project-b dev`、`shell dev` 可独立启动。根 `package.json` 不再提供应用启动或构建命令。


- [ ] **Step 1: Write the failing app script test**

Create `scripts/app-scripts.test.mjs` that reads each app `package.json` and asserts `dev`、`build`、`typecheck` 存在，且根 `package.json` 不含 `start`、`start:enterprise`、`project:dev`。

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test scripts/app-scripts.test.mjs`
Expected: FAIL because admin/showcase still delegate to root commands and root still has `start`.

- [ ] **Step 3: Give each app its own dependencies and Vite scripts, then delete root start/build commands**

以 `apps/starter` 为样板。每个前端应用声明自己用到的依赖。`admin-api` 已有 `dev` / `start` / `test`。更新 README 与 GETTING_STARTED 为 filter 命令。

- [ ] **Step 4: Start the three acceptance apps**

Run: `node --test scripts/app-scripts.test.mjs`
Expected: PASS。然后分别启动 admin、showcase、admin-api，确认页面或健康检查可用。

---

### Task 7: 建立 apps/docs 并迁入 Storybook

**Files:**

- Create: `apps/docs/package.json`, `apps/docs/.storybook/*`
- Move: 根 `.storybook` 配置到 `apps/docs`
- Modify: 根 `package.json` 删除 `storybook`、`storybook:vite`、`build-storybook`
- Test: `apps/docs` 的 storybook 启动；`pnpm run check:stories` 改到新宿主


**Interfaces:**

- Consumes: `packages/wui-react` 与 `packages/business-ui` 的 stories。
- Produces: `@pro-react-admin/docs`，脚本 `storybook`。预览只提供主题、路由和 Ant Design Provider。根 `.storybook` 删除。


- [ ] **Step 1: Write the failing docs host test**

Assert `apps/docs/package.json` 名为 `@pro-react-admin/docs` 且含 `storybook` 脚本，根目录不再有 `.storybook`。

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test scripts/docs-host.test.mjs`
Expected: FAIL because Storybook still lives at the repo root.

- [ ] **Step 3: Move Storybook into apps/docs**

扫描 `packages/wui-react`、`packages/business-ui`，以及各应用自己声明要展示的 stories。不再把 `src/app/model` 当作必需依赖，也不为预览组件启动企业 API。

- [ ] **Step 4: Start docs Storybook**

Run: `pnpm --filter @pro-react-admin/docs storybook`
Expected: 组件预览可打开。根 Storybook 启动命令不存在。

---

### Task 8: 收紧导入边界

**Files:**

- Modify: `scripts/check-import-boundaries.mjs`
- Delete: 应用对根 `src/` 兼容层的剩余引用；`src/shared/ui` 与 bootstrap/layout 再导出
- Test: `pnpm run check:import-boundaries`


**Interfaces:**

- Consumes: Task 2 的 business-ui、Task 3 的 app-shell、Task 6 的独立应用依赖。
- Produces: 应用不得引用根 `src/` 兼容层；包不得引用 `apps/`；showcase 不得导入 `@admin`。


- [ ] **Step 1: Write the failing boundary cases**

扩展边界检查：`packages/business-ui` 与 `packages/app-shell` 禁止导入 `apps/` 和根 `src/`；`apps/showcase` 禁止导入 `apps/admin`；各前端应用禁止导入 `src/app`、`src/shared`、`src/components` 兼容层。

- [ ] **Step 2: Run the boundary check to verify it fails**

Run: `pnpm run check:import-boundaries`
Expected: FAIL while apps still import root aliases.

- [ ] **Step 3: Replace remaining compatibility imports and delete unused shims**

应用改为包公开接口。删除不再使用的根再导出。

- [ ] **Step 4: Run boundary, typecheck, and acceptance commands**

Run: `pnpm run check:import-boundaries && pnpm run typecheck && pnpm run test:api`
Expected: PASS。对照设计验收清单逐项确认。

---

## Spec coverage

- 命名与旧目录删除：Task 1
- business-ui：Task 2
- app-shell 与后台布局：Task 3
- project-a Remote-only：Task 4
- showcase 收口：Task 5
- 独立脚本与删除根命令：Task 6
- apps/docs：Task 7
- 导入边界：Task 8
- 鉴权、审计、API 契约：各任务 Global Constraints，不改 HTTP 路径与登录行为
