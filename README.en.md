# Pro React Admin

[简体中文](./README.md) · [English](./README.en.md)

**An enterprise-oriented, pluggable React frontend foundation**: contracts, quality gates, and working reference implementations that turn one-off admin pages into an evolvable engineering base.

**[Try the read-only access preview →](https://pro-react-admin.vercel.app/#/preview/access)** · **[3-minute demo script](./docs/promotion/DEMO_SCRIPT_3MIN.md)** · **[Engineering facts & benchmarks](./docs/promotion/ENGINEERING_FACTS.md)** · **[Design partner program](./docs/promotion/DESIGN_PARTNER.md)**

> This is an enterprise-oriented reference implementation, not yet a commercial product with large-scale enterprise customers. We are looking for 1–3 real-world design partners and will publish scope, limitations, and reproducible facts openly.

## Why not another admin template

| Dimension                | Typical template                    | This repository                                                                                                                                                                        |
| ------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture evolution   | Pages and routes crowd into one app | Project registry, module compatibility contract, route/access policies, and import-boundary gates; supports multi-project scaffolding and microfrontends                               |
| Engineering delivery     | Single bundler or demo-first setup  | One source tree supports Vite 8 / Webpack 5, with bundle budgets, Storybook, and deployment contracts                                                                                  |
| Reference implementation | Mostly browser mocks                | Local Node + SQLite API (tenant sign-in, server authorization, persistent users/roles, transactional audit), business page patterns, CRM, tracking SDK, PWA, and a separate UI package |

**Reproducible facts**: 21 workspace projects · 183 test/spec files · 106 root scripts · 18 `ci:quality` gates · 160 Storybook UI entries · 15 public components across 7 groups · Node.js `>=22.22.2` / pnpm `>=11`. See [Engineering Facts & Benchmarks](./docs/promotion/ENGINEERING_FACTS.md) for definitions, local measurements, and reproduction commands.

[Source](https://github.com/wkylin/pro-react-admin) · [Engineering guide](./docs/architecture/ENGINEERING_OVERVIEW.md) · [Full demo](https://pro-react-admin.vercel.app) · [Storybook](https://wkylin.github.io/pro-react-admin/storybook/) · [Design partner program](./docs/promotion/DESIGN_PARTNER.md)

![Desktop workspace with business overview, navigation, and common actions](./docs/media/workspace-overview.png)

Screenshots and the [3-minute demo video](./docs/media/demo-walkthrough-3min.webm) ([MP4](./docs/media/demo-walkthrough-3min.mp4) · [English subtitles](./docs/media/demo-walkthrough-3min.en.vtt)) show a local demo. The public preview uses fictional data and is read-only.

<details>
<summary>Access management and mobile notifications</summary>

| Public access preview                                                               | Mobile notifications                                                                           |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![Fictional members, approvals, and audit records](./docs/media/access-preview.png) | <img src="./docs/media/mobile-notifications.png" alt="Mobile notification list" width="260" /> |

</details>

Built with React 19, Ant Design 6, React Router 7, Zustand 5, and TypeScript 6.

## Start your project

Use **Node.js >=22.22.2** and **pnpm >=11**, as declared in the root `package.json`.

```bash
# If pnpm is not installed: npm install --global pnpm@11
git clone https://github.com/wkylin/pro-react-admin.git
cd pro-react-admin
pnpm install --frozen-lockfile
pnpm run project:create myApp --preset enterprise
pnpm install
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/myApp dev
```

Run these commands from the repository root. Start the local API and the generated app in separate terminals.

The Enterprise preset creates an independent project within the workspace. It defaults to Vite. First API startup creates an isolated SQLite demo tenant. Open the address printed in the terminal and use the local demo account shown on the sign-in page.

To inspect the generated files before creating a project, use `pnpm run project:create myApp --preset enterprise --dry-run`. See the [project scaffold guide](./docs/development/MULTI_PROJECT.md) for module registration, build commands, and production configuration.

## Explore the demo

- [Public access preview](https://pro-react-admin.vercel.app/#/preview/access): browse fictional members, approvals, and audit records without signing in or changing data.
- [Full showcase](https://pro-react-admin.vercel.app): sign in to explore the dashboard, notifications, and business page patterns.
- [All GitHub Pages applications](https://wkylin.github.io/pro-react-admin/portal.html): showcase, Enterprise demo, multi-project examples, microfrontends, and Storybook. New changes appear after a successful deployment.

To run the showcase locally, start `pnpm --filter @pro-react-admin/admin-api dev` and `pnpm --filter @pro-react-admin/showcase dev`. Open the printed `/#/signin` address, select `admin@test.com` to fill the password generated for your browser, then sign in and complete the slider interaction. There is no shared fixed password. Development tracking uses memory and does not require MongoDB.

The showcase uses browser demo providers. Dashboard figures are demo data. Business page pattern records live only in the current browser workspace session, including when those patterns are opened from Enterprise.

The Enterprise preset instead uses `server/src/enterprise/` for tenant sign-in, server authorization, persistent resources, and audit records. Its local SQLite demo tenant persists across restarts. A production deployment needs its own API, database, and configuration; follow the [Enterprise guide](./docs/operations/ENTERPRISE.md).

## Webpack or Vite

Independent app scripts default to Vite. Set `BUILD_TOOL=webpack` to use Webpack. Both use the same application and component source.

| Task                  | Webpack                                                            | Vite                                                      |
| --------------------- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| Showcase frontend     | `BUILD_TOOL=webpack pnpm --filter @pro-react-admin/showcase dev`   | `pnpm --filter @pro-react-admin/showcase dev`             |
| Local API             | `pnpm --filter @pro-react-admin/admin-api dev`                     | `pnpm --filter @pro-react-admin/admin-api dev`            |
| Build the default app | `BUILD_TOOL=webpack pnpm --filter @pro-react-admin/showcase build` | `pnpm --filter @pro-react-admin/showcase build`           |
| Default app output    | `dist`                                                             | `dist-vite`                                               |
| Storybook development | `pnpm --filter @pro-react-admin/storybook storybook`               | `pnpm --filter @pro-react-admin/storybook storybook:vite` |
| Build the UI package  | `pnpm run build:lib`                                               | `pnpm run build:lib:vite`                                 |

For a generated Enterprise project, use `pnpm --filter @pro-react-admin/myApp build`. To select Webpack explicitly, use `BUILD_TOOL=webpack pnpm --filter @pro-react-admin/myApp build`. Stop the current development server before switching. Both UI package builds write to `packages/wui-react/dist`, so run them sequentially. See the [build guide](./docs/development/BUILD.md) for output paths, environment variables, and bundle reports.

## Use the components separately

The admin application is private in `package.json`. The UI package, [`@w.ui/wui-react`](./NPM_README.md), has its own build and release process. It provides base components and grouped layout, forms, data display, animation, media, visualization, and editor entry points.

Browse the [interactive Storybook](https://wkylin.github.io/pro-react-admin/storybook/) or run `pnpm --filter @pro-react-admin/storybook storybook` locally. The [package usage guide](./NPM_README.md) lists installation commands, peer dependencies, imports, and integration requirements.

## Guides and contribution

Most detailed engineering and deployment guides are currently in Chinese.

- [Getting started: commands, accounts, and local previews](./docs/development/GETTING_STARTED.md)
- [Business page patterns: UI, source, Providers, and permissions](./docs/development/PAGE_PATTERNS.md)
- [Showcase CRM demo: customers, follow-ups, and opportunity stages](./docs/development/CRM_DEMO.md), with session-only fictional data. Real Enterprise builds include persistent, tenant-scoped sales records. See the [Enterprise sales workspace](./docs/development/SALES.md)
- [Architecture and module boundaries](./docs/architecture/ARCHITECTURE.md)
- [Tenant permissions and Enterprise resources](./docs/operations/ENTERPRISE.md)
- [Multi-project scaffolding](./docs/development/MULTI_PROJECT.md) and [microfrontends](./docs/deployment/MFE_DEPLOYMENT.md)
- [GitHub Pages and Vercel deployment](./docs/deployment/PAGES_VERCEL_GUIDE.md)
- [Quality checks](./docs/development/QUALITY.md), [contribution guide](./CONTRIBUTING.md), and [security policy](./SECURITY.md)
- [Full documentation index](./docs/README.md)

Licensed under the [MIT License](./LICENSE).
