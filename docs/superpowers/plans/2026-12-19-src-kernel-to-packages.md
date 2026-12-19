# 根目录 src 收口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把各应用自己的残留搬回对应应用，把公共内核按包边界收进 `packages/`，并删除空目录、占位入口和根 `src/` 转发。

**Architecture:** 主题和文案各自成包，不接 `app-shell` 的项目可以单独依赖它们。登录、壳 Store、布局和 React 宿主运行时进入 `@pro-react-admin/app-shell`。浏览器认证、数据和请求分别进入 `@pro-react-admin/auth` 与 `@pro-react-admin/data` 的 `./browser`。`packages/platform` 继续只提供无 React 的路由、注册表、MFE 桥和版本范围。迁移期旧别名可以暂时指向新包源码，但被迁走的目录不得留在 `src/`，收口完成后删除根 `src/`。

**Tech Stack:** pnpm workspace 12.16.1、Node >=24.15.0 <25、React 19、Vite 8、Webpack 5、Storybook、Jest、Node test runner。

**Spec:** `docs/superpowers/specs/2026-12-19-src-kernel-to-packages-design.md`

## Global Constraints

- 只被一个应用使用的模块、组件、素材回到该应用。
- 被两个及以上应用或共享壳使用的能力进入公共包。
- 主题单独成包 `@pro-react-admin/theme`。不接 `app-shell` 的项目只依赖主题包。
- 文案单独成包 `@pro-react-admin/i18n`。不接 `app-shell` 的项目只依赖文案包。
- 接到 i18n 的语言切换控件放进文案包。
- starter 自行决定是否接入主题包和文案包。本轮 starter 先保持不接入。
- 登录、权限、审计、API 契约、Remote 名称、端口和环境变量保持不变：`projectA` / `projectB`、`8081` / `8082`、`MFE_PROJECTA_URL` / `MFE_PROJECTB_URL`。
- 不改租户登录方式、权限模型、审计事务或 HTTP 路径。
- 不把 `@w.ui/wui-react` 改名，不扩大其已发布公开面。
- 不在本轮拆分中英文文案文件到各应用。
- 共享包不能导入 `apps/`，也不能在收口完成后继续导入根 `src/`。
- 应用之间不能互相导入实现文件。
- `packages/auth`、`packages/data`、`packages/platform` 的默认导出继续保持无 React 页面、可供 starter 直接使用。
- 浏览器实现只能通过这些包的 `./browser` 子路径，或通过 `@pro-react-admin/app-shell`、`@pro-react-admin/theme`、`@pro-react-admin/i18n` 暴露。
- 不保留根 `src/` 兼容转发。
- 用户未要求提交时，不创建 git commit。
- 每一步都要能启动相关应用。admin 继续提供组织管理、协议页和隐私页。showcase 继续不提供这三块。

## Review Focus

- 各应用 HTML 和共享 Vite/Webpack HTML 若仍引用 `../../src/index.tsx`，删除占位入口后开发服务器会直接失败。Task 1 用入口测试钉住真实入口。
- 注册表从 `src/projects/registry.json` 迁走后，若 `config/project-registry.mjs`、MFE 校验或项目契约脚本仍读旧路径，启动和构建会失败。Task 1 用注册表测试钉住新路径。
- 请求客户端进入 `packages/data` 的 `./browser` 后，若仍直接导入认证会话或错误提示，会形成 `data` 依赖 `auth` / `app-shell`。Task 5 用注入测试钉住登录失效、租户头和错误提示仍按原行为工作。
- 主题包若继续依赖壳 Store 或 `app-shell`，Storybook 和不接壳的项目无法单独使用主题。Task 2 用只传 `projectId` 的 Provider 测试钉住。
- 文案包若不含接到 i18n 的语言切换控件，不接壳的项目无法切换语言。Task 3 用切换控件测试钉住。
- 根 `src/` 删除后，若别名、Storybook、lint 或导入边界仍扫描旧路径，质量检查会失败。Task 8 在删除前改完这些入口。

## Implementation rulings locked by this plan

- Vite 根目录仍是 `build/vite`，开发服务器继续用共享 `build/vite/index.html`。该文件和 Webpack 模板不再写 `../../src/index.tsx`；`application-html` 插件按注册表注入当前项目入口。各应用自己的 `index.html` 改为 `./src/index.tsx`。
- 注册表新路径是 `config/project-registry.json`。项目键、输出目录、Remote 名、端口和环境变量保持现状。
- 迁移期 `@theme`、`@platform`、`@app/model`、`@stateless`、`@hooks`、`@shared`、`@assets` 可以暂时指向新位置，但旧目录不得留下 re-export 文件。
- `@pro-react-admin/data/browser` 导出 `configureRequestRuntime(runtime)`、`apiClient`、`fetchClient`、`request`、`http` 和现有 core 工具。`runtime` 提供 `readStoredToken`、`readEnterpriseSession`、`getRequestIdentity`、`handleAuthenticationFailure`、`showMessage`、`logger`。
- `@pro-react-admin/auth/browser` 导出浏览器会话、权限服务、路由策略、hooks、企业/演示 API 和 `password` 工具。默认导出仍只保留同构 RBAC。
- 本计划执行中不创建 git commit。

## File Structure

- Create: `packages/theme/`、`packages/i18n/`
- Create: `packages/auth/src/browser.ts`、`packages/data/src/browser.ts`
- Create: `config/project-registry.json`
- Move: 应用残留进入 `apps/showcase`、`apps/admin`
- Move: 主题、文案、壳 Store、登录页、壳组件、React 宿主运行时进入对应包
- Modify: HTML 入口、注册表读取脚本、别名、导入边界、Storybook、token 生成脚本、i18n 校验脚本
- Delete: `src/index.tsx`、空目录、收口完成后的根 `src/`

---

### Task 1: 回迁应用残留并改真实入口

**Files:**

- Move: `src/app/modules/default.ts` 及其测试 → `apps/showcase/src/app/modules/`
- Move: `DeploymentFlow`、`AnimInViewBasic`、`NumberFlowFix`、`DottedStepper`、`SectionNotFound`、`AppEChartsCommon`、`LandingPage`、`CustomSwitch`、`DescBox` → `apps/showcase/src/components/`
- Move: `src/platform/auth/components/AuthenticatorPage.tsx` → `apps/admin/src/features/administration/`
- Move: `AuthCallback`、`PermissionGuard` → `apps/showcase/src/`
- Move: showcase 专用素材、`src/assets-optimized`、`pageContent.module.less`、`aidFn`、`confetti`、`svgExport`、`previewScale`、`useRect`、`useWebsocket`、`useCycle`、`useRootClick` 及当前无运行时引用的其余 `@hooks`、`tryCatch`、`waitTime`、`suffix` → `apps/showcase/src/`
- Move: `src/projects/registry.json` → `config/project-registry.json`
- Split: `src/app/modules/feature-manifests.test.tsx` → `apps/admin` 与 `apps/showcase` 各自的清单测试
- Modify: `apps/admin/index.html`、`apps/showcase/index.html`、`apps/shell/index.html`、`apps/project-a/index.html`、`apps/project-b/index.html`、`build/vite/index.html`、`build/webpack/index.html`、`build/vite/app.config.ts`、`scripts/vite-entry.test.mjs`、`scripts/optimize-media.mjs`、`config/project-registry.mjs`、`scripts/project-registry.test.mjs`、所有仍读取 `src/projects/registry.json` 的脚本、showcase 路由和页面导入
- Delete: `src/index.tsx`、`src/routers`、`src/config`、`src/lib`、`src/components/hooks/useOAuth`、showcase 空目录 `features/administration/pages`、`pages/terms`、`pages/privacy` 等搬迁残留
- Test: `scripts/vite-entry.test.mjs`、`scripts/project-registry.test.mjs`、`scripts/src-kernel-slice1.test.mjs`

**Interfaces:**

- Consumes: 当前占位入口 `src/index.tsx`；注册表路径 `src/projects/registry.json`。
- Produces: 各应用 HTML 使用 `./src/index.tsx`。共享 Vite HTML 不再包含 `../../src/index.tsx`。`registryFile` 为 `config/project-registry.json`。showcase 从 `apps/showcase/src/app/modules/default.ts` 装配模块。

- [ ] **Step 1: Write the failing slice-1 tests**

Create `scripts/src-kernel-slice1.test.mjs`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { workspaceRoot, registryFile } from '../config/project-registry.mjs'

test('placeholder entry and empty src dirs are gone', () => {
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src/index.tsx')), false)
  for (const dir of ['src/routers', 'src/config', 'src/lib', 'src/components/hooks/useOAuth']) {
    assert.equal(fs.existsSync(path.join(workspaceRoot, dir)), false)
  }
})

test('app html points at the app entry and registry moved to config', () => {
  for (const app of ['admin', 'showcase', 'shell', 'project-a', 'project-b']) {
    const html = fs.readFileSync(path.join(workspaceRoot, `apps/${app}/index.html`), 'utf8')
    assert.match(html, /src="\.\/src\/index\.tsx"/)
    assert.equal(html.includes('../../src/index.tsx'), false)
  }
  assert.equal(registryFile, path.join(workspaceRoot, 'config/project-registry.json'))
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src/projects/registry.json')), false)
})
```

Update `scripts/vite-entry.test.mjs` so it no longer looks for `../../src/index.tsx`. The plugin must inject the registered entry for `showcase` and `project-a`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test scripts/src-kernel-slice1.test.mjs scripts/vite-entry.test.mjs scripts/project-registry.test.mjs`
Expected: FAIL because `src/index.tsx` and `src/projects/registry.json` still exist, and app HTML still points at the placeholder.

- [ ] **Step 3: Move leftovers, rewrite entries, and move the registry**

Move only the files listed in this task. Update showcase and admin imports to the new local paths. Point `config/project-registry.mjs` and every remaining reader at `config/project-registry.json`. Change each app `index.html` script to `./src/index.tsx`. Change `build/vite/app.config.ts` so `application-html` injects the registered entry without searching for `../../src/index.tsx`. Delete `src/index.tsx` and the empty directories listed above. Split the feature-manifests test so admin and showcase each test only their own manifests.

- [ ] **Step 4: Run tests and start the affected apps**

Run: `node --test scripts/src-kernel-slice1.test.mjs scripts/vite-entry.test.mjs scripts/project-registry.test.mjs`
Expected: PASS

Run: `pnpm --filter @pro-react-admin/admin dev` and `pnpm --filter @pro-react-admin/showcase dev` long enough to confirm each app still serves its own entry. Stop both after the HTML loads.

---

### Task 2: 建立独立主题包

**Files:**

- Create: `packages/theme/package.json`、`packages/theme/tsconfig.json`、`packages/theme/src/index.ts`
- Move: `src/theme/`、`src/styles/theme-tokens.generated.css`、`src/styles/fonts.css`、`src/styles/reset.css` → `packages/theme/src/`
- Modify: `pnpm-workspace.yaml`、`package.json`、`config/path-aliases.json`、`tsconfig.paths.json`、`scripts/generate-theme-token-css.mjs`、`scripts/check-import-boundaries.mjs`、`apps/docs/.storybook/preview.tsx`、`apps/docs/package.json`、当前从 `@theme` 或 `src/theme` 导入的应用和 `app-shell`
- Test: `packages/theme/src/index.test.mjs`、现有 `src/theme/*.test.ts` 随文件迁移

**Interfaces:**

- Consumes: 现有 `ProThemeProvider`、`createAdminTheme`、token 和 CSS。
- Produces: `@pro-react-admin/theme` 导出 `ProThemeProvider`、`useProThemeContext`、`useOptionalProThemeContext`、`createAdminTheme`、`LayoutMode`、`ThemeSettings`。`ProThemeProvider` 必须接受 `projectId: string`，不读取壳 Store。包不依赖 `@pro-react-admin/app-shell`。

- [ ] **Step 1: Write the failing theme package test**

Create `packages/theme/src/index.test.mjs` that bundles `src/index.ts` and asserts the export names above. Also add a source assertion that `packages/theme/src` does not import `app-shell` or `@app/model`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test packages/theme/src/index.test.mjs`
Expected: FAIL because `packages/theme` does not exist.

- [ ] **Step 3: Create `@pro-react-admin/theme` and rewire consumers**

Create the package with React 19 and Ant Design 6 peer dependencies. Move the theme runtime and CSS. Change `ProThemeProvider` so missing `projectId` throws unless the caller passed one; do not import `useOptionalApplicationScope`. Point `@theme` at `packages/theme/src` during migration. Update Storybook preview to import from `@pro-react-admin/theme`. Update `scripts/generate-theme-token-css.mjs` to read and write inside `packages/theme`. Add workspace scripts `theme:typecheck` and `theme:test`. Do not change starter.

- [ ] **Step 4: Run theme tests and Storybook typecheck**

Run: `pnpm --filter @pro-react-admin/theme test && pnpm run check:theme-tokens && pnpm --filter @pro-react-admin/docs typecheck`
Expected: PASS

---

### Task 3: 建立独立文案包

**Files:**

- Create: `packages/i18n/package.json`、`packages/i18n/tsconfig.json`、`packages/i18n/src/index.ts`
- Move: `src/i18n/`、`src/components/stateless/LanguageSwitcher/` → `packages/i18n/src/`
- Modify: `pnpm-workspace.yaml`、`package.json`、`config/path-aliases.json`、`scripts/validate-i18n.mjs`、`scripts/check-import-boundaries.mjs`、`packages/app-shell/src/layouts/proHeader/index.tsx`、`packages/app-shell/src/bootstrap/renderApp.tsx`、`apps/docs/.storybook/preview.tsx`、`apps/docs/package.json`
- Test: `packages/i18n/src/index.test.mjs`

**Interfaces:**

- Consumes: 现有 i18n 实例、中英文 locale、接到 i18n 的 `LanguageSwitcher`。
- Produces: `@pro-react-admin/i18n` 默认导出 i18n 实例，并导出 `LanguageSwitcher`。`LanguageSwitcher` 继续使用 `@w.ui/wui-react` 的外观控件，内部调用 `i18n.changeLanguage`。包不依赖 `@pro-react-admin/app-shell`。

- [ ] **Step 1: Write the failing i18n package test**

Create `packages/i18n/src/index.test.mjs` that asserts the package exports an i18n instance with `changeLanguage` and a `LanguageSwitcher` component. Assert `packages/i18n/src` does not import `app-shell`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test packages/i18n/src/index.test.mjs`
Expected: FAIL because `packages/i18n` does not exist.

- [ ] **Step 3: Create `@pro-react-admin/i18n` and rewire consumers**

Move the runtime, locales, and bound switcher. Point `scripts/validate-i18n.mjs` at `packages/i18n/src/locales`. Make `app-shell` header import `LanguageSwitcher` from `@pro-react-admin/i18n`. Make Storybook preview import i18n from `@pro-react-admin/i18n`. Do not split locale files by app. Do not change starter.

- [ ] **Step 4: Run i18n checks**

Run: `pnpm --filter @pro-react-admin/i18n test && pnpm run check:i18n`
Expected: PASS

---

### Task 4: 把壳 Store、登录页和跨应用壳组件收入 app-shell

**Files:**

- Move: `src/app/model/`、`src/theme.tsx`、`src/styles/action-links.css`、`src/theme/ThemeFeedback.tsx`、`src/platform/auth/pages/signin/`、`AuthShowcase`、`EnterpriseSignIn`、`ProtectedRoute`、`AuthButton`、`NoMatch`、`SettingDrawer`、`ScrollToTop`、`SafeLink`、`useRemoveGlobalLoader`、`src/shared/lib/publicFn`、壳层 logo 与明暗图标 → `packages/app-shell/src/`
- Modify: `packages/app-shell/package.json`、`packages/app-shell/src/index.ts`、`packages/app-shell/src/index.test.mjs`、admin/showcase/shell/project-a/project-b 入口与路由、Storybook 扫描路径、`config/path-aliases.json`
- Test: `packages/app-shell/src/index.test.mjs`、现有登录页和 Store 测试随文件迁移

**Interfaces:**

- Consumes: Task 2 的 `@pro-react-admin/theme`；Task 3 的 `@pro-react-admin/i18n`。
- Produces: `@pro-react-admin/app-shell` 继续导出 `renderApp`、`AdminLayout`，并新增导出 `ProThemeIndex`（由现 `src/theme.tsx` 迁入）、`ProtectedRoute`、`SettingDrawer`。`app-shell` 依赖 `theme` 和 `i18n`，不再导入根 `src/`。

- [ ] **Step 1: Write the failing app-shell boundary test**

Extend `packages/app-shell/src/index.test.mjs` to assert the bundled graph does not resolve any path under repo `src/`, and that `ProtectedRoute` and `SettingDrawer` are exported.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @pro-react-admin/app-shell test`
Expected: FAIL because `app-shell` still imports root `src/` and does not export the moved components.

- [ ] **Step 3: Move shell-owned runtime into app-shell**

Move the listed files. Keep login, permission, audit, and API behavior unchanged. Update app entries to import theme runtime, login, and guards from `@pro-react-admin/app-shell` or `@pro-react-admin/theme`. Point remaining aliases at the new package source only as a temporary bridge. Do not leave re-export files in `src/`.

- [ ] **Step 4: Run app-shell tests and start admin plus showcase**

Run: `pnpm --filter @pro-react-admin/app-shell test`
Expected: PASS

Start admin and showcase, open the sign-in page, and confirm the existing login UI still renders. Stop both servers after that check.

---

### Task 5: 把浏览器请求和数据客户端收入 data 的 browser 导出

**Files:**

- Create: `packages/data/src/browser.ts`、`packages/data/src/browser/`
- Move: `src/platform/api/`、`src/platform/data/resourceEvents.ts` → `packages/data/src/browser/`
- Modify: `packages/data/package.json` exports、`packages/app-shell/src/bootstrap/renderApp.tsx`、admin/showcase API 导入、`src/platform/data/provider.ts`、`src/platform/data/cache.ts` 的调用方
- Delete: `src/platform/data` 再导出
- Test: `packages/data/src/browser.test.mjs`、现有 api/data 测试随文件迁移

**Interfaces:**

- Consumes: 现有 `request.js`、`http.js`、`client.ts`、`resourceEvents.ts`。
- Produces:

```ts
export interface RequestRuntime {
  readStoredToken(): string | null
  readEnterpriseSession(): { token: string; tenantId: string } | null
  getRequestIdentity(): { token?: string; tenantId?: string }
  handleAuthenticationFailure(): void
  showMessage: (type: string, content: string) => void
  logger: { warn: (...args: unknown[]) => void; info: (...args: unknown[]) => void; error: (...args: unknown[]) => void }
}
export function configureRequestRuntime(runtime: RequestRuntime): void
```

`@pro-react-admin/data` 默认导出保持不变。`@pro-react-admin/data/browser` 导出上述接口以及 `apiClient`、`fetchClient`。`packages/data` 不导入 `@pro-react-admin/auth` 或 `@pro-react-admin/app-shell`。

- [ ] **Step 1: Write the failing request-runtime test**

Create `packages/data/src/browser.test.mjs` that calls `configureRequestRuntime` with a fake runtime, then asserts a request reads the fake token and tenant, and that an authentication failure calls `handleAuthenticationFailure` and `showMessage`. Also assert `packages/data/src` does not import `auth` or `app-shell`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test packages/data/src/browser.test.mjs`
Expected: FAIL because `./browser` does not exist.

- [ ] **Step 3: Move the browser client and inject runtime from app-shell**

Move the request client. Replace direct imports of session, feedback, and logger with `configureRequestRuntime`. In `renderApp`, configure the runtime with the existing session helpers, `showMessage`, and logger so login-expired redirects and error toasts stay the same. Update admin and showcase API modules to import from `@pro-react-admin/data/browser`. Delete `src/platform/data` re-exports after callers switch to `@pro-react-admin/data`.

- [ ] **Step 4: Run data tests**

Run: `pnpm --filter @pro-react-admin/data test && node --test packages/data/src/browser.test.mjs`
Expected: PASS

---

### Task 6: 把浏览器认证运行时收入 auth 的 browser 导出

**Files:**

- Create: `packages/auth/src/browser.ts`
- Move: `src/platform/auth/model/`、`services/`、`hooks/`、`api/`、`mocks/`、`src/shared/lib/password.ts` → `packages/auth/src/browser/`
- Modify: `packages/auth/package.json` exports、`packages/app-shell` 登录与守卫导入、admin/showcase 权限导入、`scripts/check-import-boundaries.mjs`
- Test: `packages/auth/src/browser.test.mjs`、现有 auth 测试随文件迁移

**Interfaces:**

- Consumes: Task 5 的 `@pro-react-admin/data/browser`。
- Produces: `@pro-react-admin/auth` 默认导出保持现有同构 RBAC。`@pro-react-admin/auth/browser` 导出 `readStoredToken`、`readEnterpriseSession`、`getRequestIdentity`、`handleAuthenticationFailure`、`permissionService`、`authService`、`usePermission`、`useAuth`、企业/演示 API 和 password 工具。默认导出文件不得导入 React 页面。

- [ ] **Step 1: Write the failing auth browser test**

Create `packages/auth/src/browser.test.mjs` that imports `@pro-react-admin/auth` and asserts the default export still has `permits` and does not export `readStoredToken`. Then import the browser entry and assert `readStoredToken` and `usePermission` exist.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test packages/auth/src/browser.test.mjs`
Expected: FAIL because `./browser` does not exist.

- [ ] **Step 3: Move browser auth runtime**

Move the listed files. Keep session key names, token rules, and permission evaluation unchanged. Update `app-shell` to configure the data request runtime from `@pro-react-admin/auth/browser`. Update admin and showcase imports. Do not move `AuthenticatorPage`, `AuthCallback`, or `PermissionGuard` again; Task 1 already placed them.

- [ ] **Step 4: Run auth tests and starter typecheck**

Run: `pnpm --filter @pro-react-admin/auth test && pnpm --filter @pro-react-admin/starter typecheck`
Expected: PASS

---

### Task 7: 把其余 React 宿主能力收入 app-shell

**Files:**

- Move: `src/platform/errors`、`feedback`、`keep-alive`、`pwa`、`tracking`、`telemetry`、`config`、以及 `navigation` / `modules` / `mfe` 的 React 包装 → `packages/app-shell/src/platform/`
- Modify: 所有仍从 `@platform` 导入这些能力的应用、`app-shell`、测试
- Delete: `src/platform` 中对 `@pro-react-admin/platform`、`@pro-react-admin/auth`、`@pro-react-admin/data` 的再导出
- Test: 现有 platform 测试随文件迁移；`packages/app-shell/src/index.test.mjs`

**Interfaces:**

- Consumes: Task 5 和 Task 6 的 browser 导出；`@pro-react-admin/platform` 的无 React 内核。
- Produces: 应用从 `@pro-react-admin/app-shell` 或对应包公开接口导入宿主能力。`packages/platform` 默认导出保持不变。根 `src/platform` 不再存在。

- [ ] **Step 1: Write the failing host-runtime test**

Add a Node test `scripts/src-kernel-platform.test.mjs` that asserts `src/platform` does not exist and that `packages/platform/src/index.ts` still exports the React-free kernel.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/src-kernel-platform.test.mjs`
Expected: FAIL because `src/platform` still exists.

- [ ] **Step 3: Move remaining React host runtime**

Move the listed directories. Change navigation, modules, and mfe wrappers to call `@pro-react-admin/platform` directly. Update imports. Delete leftover re-export files.

- [ ] **Step 4: Run host tests**

Run: `node --test scripts/src-kernel-platform.test.mjs && pnpm --filter @pro-react-admin/platform test && pnpm --filter @pro-react-admin/app-shell test`
Expected: PASS

---

### Task 8: 清完剩余文件并删除根 src

**Files:**

- Move: `src/sw.ts` → `build/sw.ts`
- Move: `src/vite-env.d.ts` → `build/vite/vite-env.d.ts`
- Move: 仍留在 `src/assets` 的壳层素材 → `packages/app-shell`；showcase 素材应已在 Task 1 迁走
- Move: `src/styles/animate.css` 若仍被引用，随引用方迁移
- Modify: `build/vite/app.config.ts`、`build/webpack/webpack.prod.js`、`eslint.config.js`、Storybook `stories`/`staticDirs`、`config/path-aliases.json`、`tsconfig.paths.json`、`scripts/check-import-boundaries.mjs`、lint/stylelint/prettier 脚本、`package.json` sideEffects
- Delete: 根 `src/`
- Test: `scripts/src-kernel-closeout.test.mjs`

**Interfaces:**

- Consumes: Tasks 1-7 的新路径。
- Produces: 仓库中不存在根 `src/`。`packages/*` 不导入 `src/` 或 `apps/`。应用不导入其他应用。starter 仍只依赖 `auth`、`data`、`platform`、`contracts`。

- [ ] **Step 1: Write the failing close-out test**

Create `scripts/src-kernel-closeout.test.mjs`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { workspaceRoot } from '../config/project-registry.mjs'

test('root src is gone and starter stays independent of theme and i18n packages', () => {
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src')), false)
  const starter = JSON.parse(fs.readFileSync(path.join(workspaceRoot, 'apps/starter/package.json'), 'utf8'))
  assert.equal(starter.dependencies['@pro-react-admin/theme'], undefined)
  assert.equal(starter.dependencies['@pro-react-admin/i18n'], undefined)
  assert.equal(starter.dependencies['@pro-react-admin/app-shell'], undefined)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/src-kernel-closeout.test.mjs`
Expected: FAIL because root `src/` still exists.

- [ ] **Step 3: Move remaining files, tighten boundaries, delete src**

Move `src/sw.ts` and any leftover assets. Update service-worker build paths. Make Storybook scan `packages/theme`、`packages/i18n`、`packages/app-shell`、`packages/wui-react`、`packages/business-ui` and declared app stories. Forbid `theme`、`i18n`、`app-shell`、`auth`、`data`、`platform` from importing `src/` or `apps/`. Remove aliases that only existed for root `src/`. Delete root `src/`.

- [ ] **Step 4: Run close-out checks and start the apps**

Run: `node --test scripts/src-kernel-closeout.test.mjs && pnpm run check:import-boundaries && pnpm run typecheck && pnpm --filter @pro-react-admin/starter typecheck`
Expected: PASS

Start `admin`、`showcase`、`shell`、`project-a`、`project-b`、`docs storybook`、`admin-api` with their existing filter scripts and confirm each still starts. Confirm admin still has organization management, terms, and privacy. Confirm showcase still lacks those three. Confirm project-a standalone still opens its own Remote page. Confirm starter still starts with its own light/dark switch and English copy.

Verify in the browser:

- admin 登录页和企业登录流程
- showcase 模拟登录和语言切换
- Storybook 预览能使用主题和文案，且不依赖后台布局
- starter 仍是自己的明暗切换和英文界面
