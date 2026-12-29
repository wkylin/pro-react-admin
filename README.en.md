# Pro React Admin

[简体中文](./README.md) · [English](./README.en.md)

**A pluggable React foundation for enterprise admin products.** One source tree runs on Vite or Webpack. Features plug in through a module contract. Tenant isolation, server-side authorization, and transactional audit live in a separate API.

**[Read-only access preview →](https://pro-react-admin.vercel.app/#/preview/access)** · **[Full demo](https://pro-react-admin.vercel.app)** · **[Microfrontend workspace](https://wkylin.github.io/pro-react-admin/mfe/#/portal)** · **[Enterprise entry](https://pro-react-admin-enterprise.vercel.app/#/signin)** · **[Foundation guide](./docs/FOUNDATION.md)** · **[Storybook](https://wkylin.github.io/pro-react-admin/storybook/)**

This is a working reference implementation. The public preview uses fictional data. Production identity, databases, and RPO/RTO stay with the deploying team.

![Desktop workspace with business overview, navigation, and common actions](./docs/media/workspace-overview.png)

## Online previews

| System | Open | What to expect |
| --- | --- | --- |
| Full showcase | [Vercel demo](https://pro-react-admin.vercel.app/#/signin) · [Read-only access preview](https://pro-react-admin.vercel.app/#/preview/access) | Charts, page patterns and demo features; select a demo account on the sign-in page. |
| Microfrontend Shell | [Application portal](https://wkylin.github.io/pro-react-admin/mfe/#/portal) · [Architecture map](https://wkylin.github.io/pro-react-admin/mfe/#/architecture) · [Communication log](https://wkylin.github.io/pro-react-admin/mfe/#/communications) | Shell keeps its navigation while loading A and B into the content area. |
| Requirements center A | [Inside Shell](https://wkylin.github.io/pro-react-admin/mfe/#/projectA/requirements) · [Standalone](https://wkylin.github.io/pro-react-admin/projects/projectA/#/projectA/requirements) | Browse and create requirements and hand them over for testing. |
| Testing and quality B | [Inside Shell](https://wkylin.github.io/pro-react-admin/mfe/#/projectB/tasks) · [Standalone](https://wkylin.github.io/pro-react-admin/projects/projectB/#/projectB/tasks) | Manage test tasks and results; Chinese and English are available. |
| Enterprise workspace | [Enterprise entry](https://pro-react-admin-enterprise.vercel.app/#/signin) · [Static enterprise demo](https://wkylin.github.io/pro-react-admin/enterprise/#/signin) | The enterprise entry requires an account and an available enterprise API; the static demo uses mock data. |
| Components and index | [Storybook](https://wkylin.github.io/pro-react-admin/storybook/) · [All preview entries](https://wkylin.github.io/pro-react-admin/portal.html) | Explore components or see the entries in the current Pages deployment. |

The GitHub Pages Shell, A and B use browser demo data: requirements and test tasks can be created locally without writing to the enterprise database. Pages on the same origin can share that data; different domains and browsers do not automatically share it. Real cross-origin collaboration requires an enterprise API; see [Microfrontend development and deployment](./docs/deployment/MFE_DEPLOYMENT.md). The [Pages deployment manifest](https://wkylin.github.io/pro-react-admin/deployment.json) lists what is actually published.

As of 2026-12-27, the database referenced by the enterprise API's Production configuration is at PostgreSQL schema v5; the current code targets v12. A healthy API endpoint does not mean real sign-in and writes are ready: cookie sessions require schema v6 or later. Use the static enterprise demo until the production database has been backed up, tested in isolation, and prepared for recovery as described in the [Neon deployment guide](./docs/deployment/VERCEL_NEON_ENTERPRISE.md).

Separately deployed Vercel entries are also available: [Shell](https://pro-react-admin-shell.vercel.app/#/portal), [Project A](https://pro-react-admin-projecta.vercel.app/#/projectA/requirements), and [Project B](https://pro-react-admin-projectb.vercel.app/#/projectB/tasks). Browser data and language preferences are separate across these domains; each site's deployed configuration determines its data mode.

## What is distinctive

| | What this foundation does |
| --- | --- |
| Control plane | The session owns the tenant. Protected permission changes require another approver when an independent approver is available. A business write and its audit share one transaction. Hiding a menu does not replace server authorization. |
| Assembly | `config/project-registry.json` owns entries and outputs. Module contract v2 owns routes, resources, and Providers. Route policy owns titles, menus, and permissions. |
| Delivery | 21 workspace projects. Apps default to Vite 8; `BUILD_TOOL=webpack` selects Webpack 5. `ci:quality` runs 19 checks, including import boundaries, the route contract, and the assistant knowledge pack. |
| Data | Single-instance SQLite, or a separate Vercel API plus Neon PostgreSQL. Page patterns and the in-memory CRM stay in the current session and never write the enterprise database. |

React 19, Ant Design 6, React Router 7, Zustand 5, TypeScript 6. Requires Node.js `>=22.22.2` and pnpm `>=11`. Repository version [`7.3.0`](docs/releases/v7.3.0.md). The workspace currently has 109 root scripts and 236 test/spec files.

## Pick an entry

| Goal | Entry | Data |
| --- | --- | --- |
| Full UI, charts, editors, page patterns, in-memory CRM | `showcase` | Browser demo accounts. The password is generated in the current browser. |
| Real tenants: users, roles, approvals, audit, sales, foundation assistant | `admin` + `admin-api` | Local SQLite demo tenant. Mock mode keeps organization management only. |
| Start a new product | `pnpm run project:create myApp --preset enterprise` | Reuses sign-in, organization management, and audit. |
| Independently shipped apps behind one portal | `shell`, `project-a`, `project-b` | Module Federation. Remotes stay on 8081 and 8082. |
| A small shell without the showcase | `apps/starter` | Standalone Vite app, outside the main registry. |
| Reuse the UI | `@w.ui/wui-react` | [Package usage](./NPM_README.md). The admin app stays private. |

The foundation assistant is available in real `admin` mode and in `showcase`. Model keys stay on the API process and never go into `REACT_APP_*`.

The enterprise entry includes invitations, department hierarchies and membership, self-service password changes, approvals, audit, and persistent sales records. SCIM and OIDC are disabled by default; SCIM implements a limited subset. See [Enterprise sales](./docs/development/SALES.md) for access-control limitations affecting related records, exports, and sensitive-field search, and [Enterprise resources](./docs/operations/ENTERPRISE.md) before enabling directory synchronization.

## Run it

```bash
git clone https://github.com/wkylin/pro-react-admin.git
cd pro-react-admin
pnpm install --frozen-lockfile
```

Full demo, two terminals:

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/showcase dev
```

Open the printed `/#/signin` URL and choose `admin@test.com`. The password is generated for that browser. There is no shared fixed password.

Enterprise control plane, two terminals:

```bash
pnpm --filter @pro-react-admin/admin-api dev
pnpm --filter @pro-react-admin/admin dev
```

The first API start creates the isolated demo tenant `demo` / `admin@demo.local` / `DemoAdmin123!`. The sign-in page can fill it in, and the database survives restarts. The web app starts at 8080 and the API at 5200; if a port is taken, use the address printed in the terminal.

To generate your own enterprise entry, run `pnpm run project:create myApp --preset enterprise`, then start `admin-api` and `@pro-react-admin/myApp`.

## Current boundaries

- The OIDC adapter is present and stays off by default. Production SSO remains closed until ADR-001 is signed. There is no self-service registration. An administrator can issue a one-time invitation, and the invitee sets a password on a public page. The service does not send email. A forgotten password is reset only after another administrator approves the request and sets the new password.
- SQLite is single-instance only. Multiple instances need PostgreSQL, plus the deployer-owned backup, restore, and RPO/RTO drill.
- The public Pages and Vercel demos use fictional data; some changes stay in the browser. They are not a delivery environment.

Most engineering guides are in Chinese. Start with [Getting started](./docs/development/GETTING_STARTED.md), [Enterprise resources](./docs/operations/ENTERPRISE.md), [Deployment](./docs/deployment/DEPLOY.md), and the [documentation index](./docs/README.md). See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md). Licensed under [MIT](./LICENSE).
