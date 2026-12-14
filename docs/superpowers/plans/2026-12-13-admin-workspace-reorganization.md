# Admin Workspace Reorganization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Move the enterprise application composition root and its sales feature into `apps/admin`, while keeping existing project commands, routes, permissions, and deployment outputs working.

**Architecture:** Make the project registry resolve source roots from the workspace root, then migrate the enterprise app entry, routes, modules, workspace page, and sales feature into the app-owned directory. Keep short compatibility re-exports under `src/projects/enterprise` and update quality gates to include the new app source. Shared administration and platform code remain in their current locations until a later package extraction. Apps use the repository root as the dependency/tooling owner during this staged migration, while their local manifests define their own build and development entry points.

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

- [x] **Step 1: Add tests for a workspace-root app source and rejected escape paths**

In `scripts/project-registry.test.mjs`, add a case with `sourceRoot: 'apps/admin/src'`, `entry: 'index.tsx'`, and `routers: 'routers'`. Assert that the returned paths resolve under `<workspaceRoot>/apps/admin/src`. Add cases rejecting an absolute source root and `../outside`.

- [x] **Step 2: Run the registry tests and verify the new app source test fails**

Run: `node --test scripts/project-registry.test.mjs`
Expected: the new assertion fails because the current resolver returns `<workspaceRoot>/src/apps/admin/src` instead of `<workspaceRoot>/apps/admin/src`.

- [x] **Step 3: Make every registered source root workspace-relative**

Change `config/project-registry.mjs` validation and resolution to anchor `sourceRoot` at `workspaceRoot`. Prefix existing registry paths with `src/`. Generate new project roots as `src/projects/<name>`, and resolve the scaffolder output path from the workspace root. Keep entry, router, and expose paths relative to their source root.

- [x] **Step 4: Update registry consumers and generated fixtures**

Update `scripts/validate-project-registry.mjs`, `scripts/pages-plan.test.mjs`, and `scripts/dist-tools.test.mjs` to resolve registered source roots from the workspace root. Preserve the shell Remote static import checks under `src/projects/shell`.

- [x] **Step 5: Run focused project registry tests**

Run: `node --test scripts/project-registry.test.mjs scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs && pnpm run check:docs`
Expected: all focused registry, project generation, Pages planning, output-path, and generated project-reference checks pass.

- [x] **Step 6: Regenerate the source-root reference**

Change the generated reference heading from paths relative to `src` to paths relative to the repository root, then run `pnpm run generate:docs`.

- [x] **Step 7: Re-run registry and documentation checks**

Run: `node --test scripts/project-registry.test.mjs scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs && pnpm run check:project-registry && pnpm run check:docs`
Expected: focused tests, all five registered projects, and the generated reference pass.

- [x] **Step 8: Commit the path contract**

```bash
git add docs/superpowers/plans/2026-12-13-admin-workspace-reorganization.md config/project-registry.mjs src/projects/registry.json scripts/project-registry.test.mjs scripts/create-project.mjs scripts/validate-project-registry.mjs scripts/generate-project-reference.mjs docs/reference/PROJECT_REFERENCE.md scripts/pages-plan.test.mjs scripts/dist-tools.test.mjs
git commit -m "refactor(workspace): resolve app roots from repository root"
```

### Task 2: Move the Enterprise composition root and sales feature into `apps/admin`

**Files:**

- Create: `apps/admin/package.json`
- Create: `apps/admin/src/index.tsx`
- Create: `apps/admin/src/modules.ts`
- Create: `apps/admin/src/moduleSelection.ts`
- Create: `apps/admin/src/moduleSelection.test.ts`
- Create: `apps/admin/src/routers/index.tsx`
- Create: `apps/admin/src/pages/EnterpriseWorkspace.tsx`
- Move: `src/features/sales/**` to `apps/admin/src/features/sales/**`
- Modify: `pnpm-workspace.yaml`
- Modify: `src/projects/registry.json`
- Modify: `config/path-aliases.json`
- Modify: `scripts/create-project.mjs`
- Modify: `scripts/project-registry.test.mjs`
- Modify: `scripts/route-contract.mjs`
- Create: `scripts/route-contract.test.mjs`
- Modify: `build/webpack/webpack.common.js`
- Modify: `build/webpack/webpack.prod.js`
- Modify: `docs/development/SALES.md`
- Modify: `src/projects/enterprise/**` as compatibility re-exports
- Modify: `src/app/modules/EnterpriseWorkspace.tsx` as a compatibility re-export

**Interfaces:**

- Consumes: Task 1 workspace-root `sourceRoot` resolver and `@admin` path alias.
- Produces: Enterprise project source root `apps/admin/src`, the unchanged Enterprise build project id and output, and sales imports through `@admin/features/sales`.

- [x] **Step 1: Add module selection and alias tests before moving the files**

Verify the Enterprise module selector returns only administration in demo mode and administration plus sales in real API mode. Extend alias tests to assert `@admin` resolves to `apps/admin/src` and `@routers` resolves to the selected app router. Add a route-contract test requiring the sales routes to be discovered at their app-owned path.

- [x] **Step 2: Run the focused tests and verify they fail**

Run: `node --test scripts/project-registry.test.mjs scripts/route-contract.test.mjs`, then `pnpm exec jest --config=tests/unit/config.cjs --runInBand apps/admin/src/moduleSelection.test.ts`
Expected: the alias assertion and route declaration lookup fail before registration and scanner updates. The Jest test is discovered and fails because the module selector is not implemented yet.

- [x] **Step 3: Move Enterprise-owned composition files**

Move the current Enterprise entry, `modules.ts`, router, and `EnterpriseWorkspace` page into `apps/admin/src`. Keep the shared app bootstrap, layouts, administration feature, and platform code in `src` for this migration stage. Point the Enterprise registry record at `apps/admin/src`.

- [x] **Step 4: Move the sales feature and add compatibility re-exports**

Move `src/features/sales` to `apps/admin/src/features/sales`. Replace Enterprise source files at the old paths with minimal re-exports so documentation and existing imports do not duplicate implementations. Remove the old sales implementation rather than making a new app depend on it. Update the moved app files to import sales through `@admin`. Keep generated Enterprise starters independent from the built-in product feature by generating only their existing organization-management module.

- [x] **Step 5: Register the app package and aliases**

Add `apps/admin` to the pnpm workspace with a private package manifest and `dev`/`build` scripts delegating to the existing Enterprise project command. During this migration, dependency installation and resolution remain owned by the root importer. Add `@admin` to `config/path-aliases.json` and regenerate `tsconfig.paths.json`. Keep the existing `@features` alias for the administration module still consumed by the showcase.

Run: `pnpm install --lockfile-only --offline`
Expected: package-manager resolution succeeds without fetching dependencies. Because this package declares no dependency fields during the staged migration, pnpm may leave the lockfile unchanged.

- [x] **Step 6: Run app resolution and manifest tests**

Run: `node --test scripts/project-registry.test.mjs scripts/route-contract.test.mjs`, then `pnpm exec jest --config=tests/unit/config.cjs --runInBand apps/admin/src/moduleSelection.test.ts`
Expected: built-in Enterprise resolves to `apps/admin/src`, built-in demo/real module selections match existing behavior, generated starters remain app-independent, route policy discovery includes sales at its new location, and aliases select the relocated router and feature.

- [x] **Step 7: Build the Enterprise app with both supported bundlers**

Run: `pnpm --filter @pro-react-admin/admin run build` and `BUILD_TOOL=vite pnpm --filter @pro-react-admin/admin run build`
Expected: both Webpack and Vite builds succeed and continue to emit the existing Enterprise output directories. The Webpack lint and purge-content inputs include both shared `src` and the selected app source root.

- [x] **Step 8: Commit the Enterprise app move**

```bash
git add docs/superpowers/plans/2026-12-13-admin-workspace-reorganization.md apps/admin pnpm-workspace.yaml src/projects/registry.json config/path-aliases.json tsconfig.paths.json src/projects/enterprise src/app/modules/EnterpriseWorkspace.tsx src/features/sales scripts/create-project.mjs scripts/project-registry.test.mjs scripts/route-contract.mjs scripts/route-contract.test.mjs build/webpack/webpack.common.js build/webpack/webpack.prod.js docs/development/SALES.md
git commit -m "refactor(admin): move enterprise app and sales feature"
```

### Task 3: Extend quality gates and current-state documentation to the new app root

**Files:**

- Modify: `package.json`
- Modify: `eslint.config.js`
- Modify: `tsconfig.json`
- Modify: `tsconfig.strict-boundaries.json`
- Modify: `tests/unit/config.cjs`
- Modify: `scripts/check-hardcoded-copy.mjs`
- Create: `scripts/check-hardcoded-copy.test.mjs`
- Modify: `scripts/generate-storybook-props.mjs`
- Modify: `.storybook/main.ts`
- Modify: `.storybook/vite/main.ts`
- Modify: `docs/architecture/ARCHITECTURE.md`
- Modify: `docs/architecture/TARGET_ARCHITECTURE.md`
- Modify: `docs/architecture/TARGET_APPS.md`
- Modify: `docs/architecture/TARGET_PACKAGES.md`
- Modify: `docs/development/SRC_DIRECTORY_GUIDE.md`
- Modify: `docs/development/PAGE_PATTERNS.md`

**Interfaces:**

- Consumes: Task 2 canonical code location `apps/admin/src` and the compatibility re-exports in `src/projects/enterprise`.
- Produces: app source included in type checking, lint/format, localization scanning, Storybook source scans, and unit coverage discovery.

- [ ] **Step 1: Add app files to TypeScript, lint, format, and coverage inputs**

Extend root type checking and strict checks to `apps/admin/src`. Extend ESLint, Stylelint, Prettier, and lint-staged globs to include the app source. Apply the existing browser-environment lint rule to the app source. Include app source in unit coverage discovery.

- [ ] **Step 2: Add the app root to UI-copy and Storybook source scans**

Scan `apps/admin/src` alongside `src` in the hardcoded-copy check, preserving repository-relative baseline keys. Add app-owned stories to both Storybook builders and allow the prop scanner to resolve type declarations from the app source. Keep the existing component-props catalog roots limited to UI component directories.

- [ ] **Step 3: Run quality checks against the migrated app**

Run: `pnpm run typecheck && pnpm run typecheck:boundaries && pnpm run lint && pnpm run check:i18n && pnpm run check:stories && pnpm run check:aliases && pnpm run check:project-contracts`
Expected: checks include `apps/admin/src` and pass without weakening existing strict or localization rules.

- [ ] **Step 4: Regenerate project references and update current-state docs**

Run `pnpm run check:docs` to verify the generated project reference remains current. Update the current architecture, target-to-current mapping, directory guide, and module guide to say Enterprise composition and sales are under `apps/admin`, while shared administration and platform code remain under `src` during migration. Keep the long-term target structure and compatibility notes intact.

- [ ] **Step 5: Validate docs, routes, and the focused Enterprise browser tests**

Run: `pnpm run check:docs && pnpm run check:route-contract && pnpm run test:e2e:enterprise`
Expected: generated references, route policies, and Enterprise browser behavior remain valid.

- [ ] **Step 6: Commit the quality-gate and documentation updates**

```bash
git add package.json eslint.config.js tsconfig.json tsconfig.strict-boundaries.json tests/unit/config.cjs scripts/check-hardcoded-copy.mjs scripts/check-hardcoded-copy.test.mjs scripts/generate-storybook-props.mjs .storybook/main.ts .storybook/vite/main.ts docs/architecture/ARCHITECTURE.md docs/architecture/TARGET_ARCHITECTURE.md docs/architecture/TARGET_APPS.md docs/architecture/TARGET_PACKAGES.md docs/development/SRC_DIRECTORY_GUIDE.md docs/development/PAGE_PATTERNS.md
git commit -m "refactor(workspace): include admin app in quality gates"
```

---

After these tasks, the Enterprise app and its sales feature have a concrete owner under `apps/admin`. Shared administration and platform layers remain explicit transitional dependencies. API relocation and extracting `auth`, `data`, `platform`, `contracts`, and `business-ui` remain later migrations defined in `TARGET_ARCHITECTURE.md`.
