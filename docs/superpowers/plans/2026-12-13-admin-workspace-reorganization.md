# Admin Workspace Reorganization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Move the enterprise application composition root and its sales feature into `apps/admin`, while keeping existing project commands, routes, permissions, and deployment outputs working.

**Architecture:** Make the project registry resolve source roots from the workspace root, then migrate the enterprise app entry, routes, modules, workspace page, and sales feature into the app-owned directory. Keep short compatibility re-exports under `src/projects/enterprise` and update quality gates to include the new app source. Shared administration and platform code remain in their current locations until a later package extraction.

**Tech Stack:** pnpm workspace, TypeScript 6, React 19, Webpack/Vite project registry, Node test runner, Jest, Playwright.

**Spec:** `docs/architecture/TARGET_ARCHITECTURE.md`, `docs/architecture/TARGET_APPS.md`, `docs/architecture/TARGET_PACKAGES.md`.

## Global Constraints

- “Pro React Admin 逐步收敛为一个 pnpm 工作区。应用是可独立启动、构建和部署的组合根，可复用能力通过有明确公开接口的包提供。”
- “迁移不会一次性通过搬目录达成，每一步都要保留可运行、可验证的主干。”
- “保持现有 URL、角色行为、Mock/真实 API 分流和部署产物语义。”
- “`apps/*` 可以组合包，包不能导入任何应用源码。”
- “项目注册器使用显式仓库相对路径，不依赖源码必须位于 `src/` 下。”
- “只有至少两个实际消费者，或确有独立发布、版本治理和测试需求时，才抽成共享包。”

## Review Focus

- A registry source root that contains `..` or is absolute must fail validation before builds can read outside the workspace. Task 1 adds validation tests.
- An app root nested below a repository path must resolve its entry, router, and Module Federation expose relative to that app root. Task 1 adds resolver tests.
- Existing project records and generated project drafts must keep their source files under the same repository locations after the registry becomes workspace-relative. Task 1 tests built-in projects and scaffolding.
- The Enterprise demo and real API modes must select the same module sets they select today after the module file moves. Task 2 adds module selection coverage.
- The relocated Sales feature must resolve through both TypeScript and bundler aliases and remain absent from the showcase route tree. Task 2 tests alias resolution and validates the Enterprise build.

---

### Task 1: Resolve project source roots from the workspace root

**Files:**

- Modify: `scripts/project-registry.test.mjs`
- Modify: `config/project-registry.mjs`
- Modify: `src/projects/registry.json`
- Modify: `scripts/create-project.mjs`
- Modify: `scripts/validate-project-registry.mjs`
- Modify: `scripts/generate-project-reference.mjs`
- Modify: generated `docs/reference/PROJECT_REFERENCE.md`
- Modify: `scripts/pages-plan.test.mjs`
- Modify: `scripts/dist-tools.test.mjs`

**Interfaces:**

- Consumes: Current registry project fields `sourceRoot`, `entry`, `routers`, and `mfeExpose`.
- Produces: `resolveProject(name).sourceRoot`, `.entry`, `.routers`, and `.mfeExpose` as absolute paths contained within the workspace root.

- [ ] **Step 1: Add tests for a workspace-root app source and rejected escape paths**

In `scripts/project-registry.test.mjs`, add a case with `sourceRoot: 'apps/admin/src'`, `entry: 'index.tsx'`, and `routers: 'routers'`. Assert that the returned paths resolve under `<workspaceRoot>/apps/admin/src`. Add cases rejecting an absolute source root and `../outside`.

- [ ] **Step 2: Run the registry tests and verify the new app source test fails**

Run: `node --test scripts/project-registry.test.mjs`
Expected: the new assertion fails because the current resolver returns `<workspaceRoot>/src/apps/admin/src` instead of `<workspaceRoot>/apps/admin/src`.

- [ ] **Step 3: Make every registered source root workspace-relative**

Change `config/project-registry.mjs` validation and resolution to anchor `sourceRoot` at `workspaceRoot`. Prefix existing registry paths with `src/`. Generate new project roots as `src/projects/<name>`, and resolve the scaffolder output path from the workspace root. Keep entry, router, and expose paths relative to their source root.

- [ ] **Step 4: Update registry consumers and generated fixtures**

Update `scripts/validate-project-registry.mjs`, `scripts/pages-plan.test.mjs`, and `scripts/dist-tools.test.mjs` to resolve registered source roots from the workspace root. Preserve the shell Remote static import checks under `src/projects/shell`.

- [ ] **Step 5: Run focused project registry tests**

Run: `node --test scripts/project-registry.test.mjs scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs && pnpm run check:docs`
Expected: all focused registry, project generation, Pages planning, output-path, and generated project-reference checks pass.

- [ ] **Step 6: Regenerate the source-root reference**

Change the generated reference heading from paths relative to `src` to paths relative to the repository root, then run `pnpm run generate:docs`.

- [ ] **Step 7: Re-run registry and documentation checks**

Run: `node --test scripts/project-registry.test.mjs scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs && pnpm run check:project-registry && pnpm run check:docs`
Expected: focused tests, all five registered projects, and the generated reference pass.

- [ ] **Step 8: Commit the path contract**

```bash
git add docs/superpowers/plans/2026-12-13-admin-workspace-reorganization.md config/project-registry.mjs src/projects/registry.json scripts/project-registry.test.mjs scripts/create-project.mjs scripts/validate-project-registry.mjs scripts/generate-project-reference.mjs docs/reference/PROJECT_REFERENCE.md scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs
git commit -m "refactor(workspace): resolve app roots from repository root"
```

### Task 2: Move the Enterprise composition root and sales feature into `apps/admin`

**Files:**

- Create: `apps/admin/package.json`
- Create: `apps/admin/src/index.tsx`
- Create: `apps/admin/src/modules.ts`
- Create: `apps/admin/src/routers/index.tsx`
- Create: `apps/admin/src/pages/EnterpriseWorkspace.tsx`
- Move: `src/features/sales/**` to `apps/admin/src/features/sales/**`
- Modify: `pnpm-workspace.yaml`
- Modify: `pnpm-lock.yaml`
- Modify: `src/projects/registry.json`
- Modify: `config/path-aliases.json`
- Modify: `src/projects/enterprise/**` as compatibility re-exports
- Modify: `src/app/modules/feature-manifests.test.tsx` or a focused `apps/admin/src/modules.test.ts`
- Modify: `scripts/project-registry.test.mjs`

**Interfaces:**

- Consumes: Task 1 workspace-root `sourceRoot` resolver and `@admin` path alias.
- Produces: Enterprise project source root `apps/admin/src`, the unchanged Enterprise build project id and output, and sales imports through `@admin/features/sales`.

- [ ] **Step 1: Add module selection and alias tests before moving the files**

Verify `__APP_DEMO__` selects administration only and the real API build selects administration plus sales. Extend alias tests to assert `@admin` resolves to `apps/admin/src` and `@routers` resolves to the selected app router.

- [ ] **Step 2: Run the focused tests and verify they fail**

Run: `node --test scripts/project-registry.test.mjs`, then `pnpm exec jest --config=tests/unit/config.cjs --runInBand apps/admin/src/modules.test.ts`
Expected: the new registry alias test fails before the alias update, and the module test fails because the Enterprise module source is not yet at its target path.

- [ ] **Step 3: Move Enterprise-owned composition files**

Move the current Enterprise entry, `modules.ts`, router, and `EnterpriseWorkspace` page into `apps/admin/src`. Keep the shared app bootstrap, layouts, administration feature, and platform code in `src` for this migration stage. Point the Enterprise registry record at `apps/admin/src`.

- [ ] **Step 4: Move the sales feature and add compatibility re-exports**

Move `src/features/sales` to `apps/admin/src/features/sales`. Replace Enterprise source files at the old paths with minimal re-exports so documentation and existing imports do not duplicate implementations. Update the moved app files to import sales through `@admin`.

- [ ] **Step 5: Register the app package and aliases**

Add `apps/admin` to the pnpm workspace with a private package manifest. Add `@admin` to `config/path-aliases.json` and regenerate `tsconfig.paths.json`. Keep the existing `@features` alias for the administration module still consumed by the showcase.

Run: `pnpm install --lockfile-only --offline`
Expected: the lockfile records the new workspace importer without fetching dependencies.

- [ ] **Step 6: Run app resolution and manifest tests**

Run: `node --test scripts/project-registry.test.mjs`, then `pnpm exec jest --config=tests/unit/config.cjs --runInBand apps/admin/src/modules.test.ts`
Expected: built-in Enterprise resolves to `apps/admin/src`, demo/real module selections match the existing behavior, and aliases select the relocated router and feature.

- [ ] **Step 7: Build the Enterprise app with both supported bundlers**

Run: `pnpm run build:enterprise` and `BUILD_TOOL=vite pnpm run project:build enterprise`
Expected: both builds succeed and continue to emit the existing Enterprise output directories.

- [ ] **Step 8: Commit the Enterprise app move**

```bash
git add apps/admin pnpm-workspace.yaml pnpm-lock.yaml src/projects/registry.json config/path-aliases.json tsconfig.paths.json src/projects/enterprise src/features/sales
git commit -m "refactor(admin): move enterprise app and sales feature"
```

### Task 3: Extend quality gates and current-state documentation to the new app root

**Files:**

- Modify: `package.json`
- Modify: `tsconfig.json`
- Modify: `tsconfig.strict-boundaries.json`
- Modify: `tests/unit/config.cjs`
- Modify: `scripts/check-hardcoded-copy.mjs`
- Modify: `scripts/generate-storybook-props.mjs`
- Modify: `docs/architecture/ARCHITECTURE.md`
- Modify: `docs/development/SRC_DIRECTORY_GUIDE.md`
- Modify: generated `docs/reference/PROJECT_REFERENCE.md`

**Interfaces:**

- Consumes: Task 2 canonical code location `apps/admin/src` and the compatibility re-exports in `src/projects/enterprise`.
- Produces: app source included in type checking, lint/format, localization scanning, Storybook source scans, and unit coverage discovery.

- [ ] **Step 1: Add app files to TypeScript, lint, format, and coverage inputs**

Extend root type checking and strict feature checks to `apps/admin/src`. Extend lint and formatting globs to include the app source. Include app source in unit coverage discovery.

- [ ] **Step 2: Add the app root to UI-copy and Storybook source scans**

Update source directory lists to scan `apps/admin/src` while retaining `src` and `packages/wui-react/src`.

- [ ] **Step 3: Run quality checks against the migrated app**

Run: `pnpm run typecheck && pnpm run lint && pnpm run check:i18n && pnpm run check:aliases && pnpm run check:project-contracts`
Expected: checks include `apps/admin/src` and pass without weakening existing strict or localization rules.

- [ ] **Step 4: Regenerate project references and update current-state docs**

Run `pnpm run generate:docs`. Update the current architecture and directory guide to say Enterprise composition and sales are under `apps/admin`, while shared administration and platform code remain under `src` during migration.

- [ ] **Step 5: Validate docs, routes, and the focused Enterprise browser tests**

Run: `pnpm run check:docs && pnpm run check:route-contract && pnpm run test:e2e:enterprise`
Expected: generated references, route policies, and Enterprise browser behavior remain valid.

- [ ] **Step 6: Commit the quality-gate and documentation updates**

```bash
git add package.json tsconfig.json tsconfig.strict-boundaries.json tests/unit/config.cjs scripts/check-hardcoded-copy.mjs scripts/generate-storybook-props.mjs docs/architecture/ARCHITECTURE.md docs/development/SRC_DIRECTORY_GUIDE.md docs/reference/PROJECT_REFERENCE.md
git commit -m "refactor(workspace): include admin app in quality gates"
```

---

After these tasks, the Enterprise app and its sales feature have a concrete owner under `apps/admin`. Shared administration and platform layers remain explicit transitional dependencies. API relocation and extracting `auth`, `data`, `platform`, `contracts`, and `business-ui` remain later migrations defined in `TARGET_ARCHITECTURE.md`.
