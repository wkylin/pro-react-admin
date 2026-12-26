# Pro React Admin Starter

Lightweight React 19 + Ant Design 6 + TypeScript + Vite admin scaffold with zero showcase bloat.

## Highlights

- **Minimal dependency footprint**: React, React Router, Ant Design, Zustand and the workspace's `auth`, `contracts`, `data` and `platform` packages.
- **Account-free RBAC sandbox**: Instant `Admin / Editor / Viewer` role switcher in the header so teams can verify menu, button, and route guards immediately.
- **Clean `BrowserRouter` routes**: No `#/` hash URLs, lazy-loaded pages, and dark/light theme switching.

## Commands

```bash
pnpm --filter @pro-react-admin/starter dev
pnpm --filter @pro-react-admin/starter typecheck
pnpm --filter @pro-react-admin/starter build
```

Run these commands from the workspace root after `pnpm install --frozen-lockfile`. The starter uses `workspace:*` packages and cannot be installed by copying `apps/starter` alone.

The role switcher and in-memory data are for demonstration: they do not authenticate users or enforce server-side access, and changes are lost on reload. Connect a real API with server-side authorization before using the scaffold for production data. BrowserRouter deployments also need the web server to serve `index.html` for application routes so that direct links and refreshes work.
