# Task 2 report — Enterprise app and sales move

## Result

Moved the built-in Enterprise composition root and sales feature into `apps/admin/src`. The Enterprise registry ID remains `enterprise`, the Webpack output remains `dist-enterprise`, and the Vite output remains `dist-vite-enterprise`. Demo module selection still includes administration only. Real API selection includes administration and sales. Shared bootstrap, administration, and platform code remain under `src`.

## RED/GREEN evidence

- Before the selector implementation, the focused Jest test was written and run with `moduleSelection.ts` absent. It failed during suite setup with `Cannot find module './moduleSelection'`, as expected. Jest initially could not start in the restricted sandbox because its runner could not connect to loopback (`connect EPERM 127.0.0.1:56185`). The same test command ran after sandbox elevation and reported the intended RED result.
- Before alias and route-scanner changes, `node --test scripts/project-registry.test.mjs scripts/route-contract.test.mjs` ran 9 tests with 7 passing and 2 failing. The alias test found `@admin` undefined. The route test found the sales route source outside `apps/admin/src/features/sales/`.
- A follow-up starter regression test first failed because generated `pages/Home.tsx` still referenced `@app/modules/EnterpriseWorkspace`, whose compatibility export now reaches the built-in admin app. The generator now points to the shared administration home. Generated starter files also assert no `salesModule` or `@admin` references.
- Final `node --test scripts/project-registry.test.mjs scripts/route-contract.test.mjs` passed all 9 tests. Focused Jest passed both module-selection cases.

## Validation

- `pnpm --filter @pro-react-admin/admin run build` — passed with Webpack, compiling in 18.94 seconds.
- `BUILD_TOOL=vite pnpm --filter @pro-react-admin/admin run build` — passed and emitted `dist-vite-enterprise`. Vite printed the existing `INEFFECTIVE_DYNAMIC_IMPORT` notice for `packages/wui-react/src/animation/index.ts`.
- `pnpm install --lockfile-only --offline` — passed without fetching dependencies. `apps/admin` has no dependency fields because dependency installation remains root-owned. pnpm therefore leaves `pnpm-lock.yaml` unchanged and does not serialize an empty importer for this workspace package.
- `pnpm run check:project-registry`, `pnpm run check:aliases`, `pnpm run check:docs`, `pnpm run check:route-contract`, and `pnpm run check:import-boundaries` all passed.
- `pnpm exec tsc6 --noEmit --pretty false --project tsconfig.json` passed.
- `git diff --check` passed.

## Files and behavior reviewed

- Added the private `@pro-react-admin/admin` workspace manifest with local `dev` and `build` scripts delegating to the existing Enterprise project commands. Added app-owned entry, router, page, module selector, and selector tests. Moved all sales implementation files to `apps/admin/src/features/sales` and changed built-in imports to `@admin`.
- Replaced the former Enterprise entry, module, router, and workspace page with compatibility re-exports. The sales implementation no longer exists under `src/features/sales`.
- Updated the project registry, alias manifest and generated TypeScript paths, route scanner, generated starter template and its tests, Webpack lint and PurgeCSS inputs, sales documentation, project reference, component catalog, module architecture documentation, and architecture viewer data.
- Verified generated Enterprise starters continue to register shared organization management and do not import the built-in admin application or sales module.

## Self-review

The Enterprise project ID, authentication selection, route and permission declarations, and output naming continue to come from the existing project registry and build configuration. The app-local feature uses `@admin` for sales imports. The shared `@features` alias remains available for the administration module used by the showcase. Webpack and Vite builds both exercised the moved app source. The pre-existing task plan edit was left unstaged and will not be included in this task commit.
