import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { format } from 'prettier'
import {
  workspaceRoot,
  registryFile,
  loadProjectRegistry,
  validateProjectRegistry,
} from '../config/project-registry.mjs'

function enterpriseRoutePolicy(withAssistant) {
  const policy = JSON.parse(fs.readFileSync(path.join(workspaceRoot, 'config/route-policy.enterprise.json'), 'utf8'))
  if (!withAssistant) delete policy['/assistant']
  policy['/records'] = {
    title: '业务记录',
    permission: 'home:read',
    menu: { parent: '/administration', order: 6, icon: 'DatabaseOutlined' },
  }
  return `${JSON.stringify(policy, null, 2)}\n`
}

function enterpriseStarterFiles(name, id, { remote = false, withAssistant = false } = {}) {
  const modules = withAssistant
    ? `[administrationModule, recordsModule, assistantModule]`
    : `[administrationModule, recordsModule]`
  return {
    'index.tsx': `import { renderApp, Application, configureAppShell } from '@pro-react-admin/app-shell'\nimport rootRouter from './routers'\nimport AuthRouter from './routers/authRouter'\nimport { reportClientError } from './observability'\nconfigureAppShell({ router: rootRouter, AuthRouter })\nwindow.addEventListener('error', (event) => reportClientError(event.error ?? event.message))\nrenderApp({ projectId: ${id}, identifierPrefix: ${id}, children: <Application name=${id} watermark={false} /> })\n`,
    'observability.ts': `export function reportClientError(error: unknown) {\n  console.error(error)\n}\n`,
    'pages/Home.tsx': `// Replace this organization-management home with your team's first business module.\nexport { default } from '@admin/features/administration/pages/HomePage'\n`,
    'features/records/module.ts': `import type { ApplicationModule } from '@platform/modules'\nimport { recordsRoutes } from './routes'\nexport const recordsModule: ApplicationModule = {\n  id: 'records',\n  contractVersion: 2,\n  version: '1.0.0',\n  compatibility: { application: '>=6.1.1 <8.0.0' },\n  capabilities: ['routes'],\n  routes: recordsRoutes,\n  data: { minimumSupportedVersion: 0, currentVersion: 0, migrations: [] },\n  uninstall: { dataPolicy: 'retain', cleanup: 'none' },\n}\n`,
    'features/records/routes.tsx': `import { lazy } from 'react'\nimport type { RouteNode } from '@platform/navigation/routes'\nconst RecordsPage = lazy(() => import('./pages/RecordsPage'))\nexport const recordsRoutes: RouteNode[] = [{ path: 'records', name: '业务记录', auth: true, element: <RecordsPage /> }]\n`,
    'features/records/pages/RecordsPage.tsx': `import { useMemo, useState } from 'react'\nimport { useTranslation } from 'react-i18next'\nimport { ResourceListPage } from '@pro-react-admin/business-ui'\nconst seed = [\n  { id: 'rec-1', name: 'Example A', status: 'open' },\n  { id: 'rec-2', name: 'Example B', status: 'closed' },\n]\nexport default function RecordsPage() {\n  const { t } = useTranslation()\n  const [search, setSearch] = useState('')\n  const data = useMemo(\n    () => seed.filter((item) => !search || item.name.includes(search) || item.id.includes(search)),\n    [search]\n  )\n  return (\n    <ResourceListPage\n      title={t('records.title')}\n      description={t('records.description')}\n      onSearch={setSearch}\n      searchValue={search}\n      searchPlaceholder={t('records.search')}\n      searchLabel={t('records.search')}\n      onReload={() => undefined}\n      retryText={t('admin.retry')}\n      refreshText={t('sales.refresh')}\n      columns={[\n        { title: t('records.name'), dataIndex: 'name' },\n        { title: t('records.status'), dataIndex: 'status' },\n      ]}\n      dataSource={data}\n      pagination={{ current: 1, pageSize: 10, total: data.length }}\n    />\n  )\n}\n`,
    'modules.ts': `import { createModuleRegistry } from '@platform/modules'\nimport { administrationModule } from '@admin/features/administration/module'\nimport { recordsModule } from './features/records/module'\n${withAssistant ? "import { assistantModule } from '@admin/features/assistant/module'\n" : ''}export const administrationModules = createModuleRegistry(${modules}, { hostVersion: __APP_VERSION__ })\n`,
    'routers/index.tsx': `import { lazy } from 'react'\nimport { ProtectedRoute, SignIn } from '@pro-react-admin/app-shell'\nimport { normalizeRouteTree, annotateRoutesWithPermissions, type RouteNode } from '@platform/navigation/routes'\nimport { ApplicationModules } from '@platform/modules'\nimport { administrationModules } from '../modules'\nconst Layout = lazy(() => import('@pro-react-admin/app-shell').then((module) => ({ default: module.AdminLayout })))\nconst Home = lazy(() => import('../pages/Home'))\nconst Terms = lazy(() => import('@admin/pages/terms'))\nconst Privacy = lazy(() => import('@admin/pages/privacy'))\nconst Exception403 = lazy(() => import('@wui/data-display/Exception/exception403'))\nconst Exception404 = lazy(() => import('@wui/data-display/Exception/exception404'))\nconst NoMatch = lazy(() => import('@stateless/NoMatch'))\nconst raw: RouteNode[] = [\n  { path: '/', name: '工作台', auth: true, element: <ApplicationModules registry={administrationModules}><ProtectedRoute><Layout /></ProtectedRoute></ApplicationModules>, children: [\n    { index: true, name: '工作台', element: <Home /> },\n    ...administrationModules.routes,\n  ] },\n  { path: 'signin', name: 'Sign in', auth: false, element: <SignIn /> },\n  { path: 'terms', name: 'Terms', auth: false, element: <Terms /> },\n  { path: 'privacy', name: 'Privacy', auth: false, element: <Privacy /> },\n  { path: '/403', name: '403', auth: false, element: <Exception403 /> },\n  { path: '/404', name: '404', auth: false, element: <Exception404 /> },\n  { path: '*', name: 'No Match', auth: false, element: <NoMatch /> },\n]\nexport const annotatedRootRouter = annotateRoutesWithPermissions(normalizeRouteTree(raw))\nexport { flattenRouteNodes as flattenRoutes } from '@platform/navigation/routes'\nexport default annotatedRootRouter\n`,
    'routers/authRouter.tsx': `import { Navigate, useLocation, matchRoutes, type RouteObject } from 'react-router-dom'\nimport type { PropsWithChildren } from 'react'\nimport { AccessGate } from '@pro-react-admin/app-shell'\nimport { usePermission, readStoredToken, evaluateAccessRequirements, canAccessPath, type AccessRequirements } from '@pro-react-admin/auth/browser'\nimport type { RouteNode } from '@platform/navigation/routes'\nimport rootRouter from './index'\nconst publicRoutes = ['/signin', '/terms', '/privacy', '/403', '/404']\nfunction isPublicRoute(path: string) { return publicRoutes.some((route) => path === route || path.startsWith(route + '/')) }\nfunction isRouteConfigPublic(routeConfig?: { auth?: boolean; meta?: { access?: string } | null }) { return !!routeConfig && (routeConfig.auth === false || routeConfig.meta?.access === 'public') }\nexport default function AuthRouter({ children }: PropsWithChildren) {\n  const { pathname } = useLocation()\n  const { current, loading } = usePermission()\n  const token = readStoredToken()\n  const matched = matchRoutes(rootRouter as RouteObject[], { pathname })?.at(-1)?.route as RouteNode | undefined\n  if (token && pathname === '/signin') return <Navigate to="/" replace />\n  if (isPublicRoute(pathname) || isRouteConfigPublic(matched)) return <>{children}</>\n  if (!token) return <Navigate to="/signin" replace />\n  if (!current && loading) return <AccessGate />\n  const allowed = current && (evaluateAccessRequirements(current, (matched?.meta ?? {}) as AccessRequirements) ?? canAccessPath(current, pathname))\n  return allowed ? <>{children}</> : <Navigate to="/403" replace />\n}\n`,
    'README.md': `# ${name}\n\n此项目使用 Enterprise 安全预设：受保护路由、租户登录、服务端授权和组织管理。真实 API 由项目配置连接。${withAssistant ? ' 本项目同时装配技术底座助手。' : ' 助手模块默认关闭，可用 \`--with-assistant\` 重新生成或在 \`modules.ts\` 中自行注册。'}\n\n\`\`\`bash\npnpm --filter @pro-react-admin/admin-api dev\npnpm --filter @pro-react-admin/${name} dev\npnpm --filter @pro-react-admin/${name} build\nPROJECT=${name} pnpm run preview:vite\n\`\`\`\n\n开发时分别启动本地 API 与本应用前端。首次启动 API 会创建隔离的本地 SQLite 演示租户；终端会显示本地账号和实际端口。构建产物默认连接同源 Enterprise API，预览时仍需启动 API。${withAssistant ? '登录后可从 Header 或 \`/#/assistant\` 打开助手。API 进程需要 \`ASSISTANT_API_KEY\` 或 \`XAI_API_KEY\`。' : ''}已有企业库要先离线迁移到当前 schema。\n\n从 \`modules.ts\` 注册业务模块，在该模块的路由中登记页面，并在 \`config/route-policy.${name}.json\` 中定义标题、菜单和访问权限；已注册模块的权限会出现在角色编辑与权限矩阵中。\`features/records\` 是可替换的列表页示例。业务数据通过模块自己的类型化 Provider 接入，参考 \`apps/admin/src/features/administration/\`。共享浏览器演示需显式设置 \`REACT_APP_USE_MOCK=true\`，正式部署应配置独立 API 与持久化数据库。\n`,
    ...(remote
      ? {
          'mfe/App.tsx': `import { AppStoreProvider } from '@app/model'\nimport { KeepAliveProvider } from '@platform/keep-alive'\nimport Home from '../pages/Home'\nexport default function RemoteApp() { return <AppStoreProvider projectId=${id}><KeepAliveProvider><Home /></KeepAliveProvider></AppStoreProvider> }\n`,
        }
      : {}),
  }
}

export function createProjectDraft(
  name,
  { remote = false, port, preset = 'blank', withAssistant = false } = {},
  registry = loadProjectRegistry()
) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || registry.projects[name])
    throw new Error('Use a new project name with letters, digits, and underscores')
  if (!['blank', 'enterprise'].includes(preset)) throw new Error(`Unknown project preset: ${preset}`)
  if (withAssistant && preset !== 'enterprise') throw new Error('--with-assistant requires --preset enterprise')
  if (!remote && port !== undefined) throw new Error('--port requires --remote')
  const next = structuredClone(registry)
  next.projects[name] = {
    sourceRoot: `apps/${name}/src`,
    entry: 'index.tsx',
    routers: 'routers',
    output: `dist-${name}`,
    ...(preset === 'enterprise' ? { authentication: 'enterprise', defaultBuildTool: 'vite' } : {}),
    ...(remote ? { mfeExpose: 'mfe/App.tsx' } : {}),
  }
  if (remote) {
    if (!Number.isInteger(port)) throw new Error('--remote requires --port <number>')
    next.remotes.push({
      name,
      label: name,
      routePath: `/${name}`,
      devPort: port,
      devUrl: `http://localhost:${port}/remoteEntry.js`,
      prodPath: `/${name}/remoteEntry.js`,
      envKey: `MFE_${name.toUpperCase()}_URL`,
    })
  }
  validateProjectRegistry(next)
  const id = JSON.stringify(name)
  const files =
    preset === 'enterprise'
      ? enterpriseStarterFiles(name, id, { remote, withAssistant })
      : {
          'index.tsx': `import { renderApp, Application, configureAppShell } from '@pro-react-admin/app-shell'\nimport rootRouter from './routers'\nimport AuthRouter from './routers/authRouter'\nconfigureAppShell({ router: rootRouter, AuthRouter })\nrenderApp({ projectId: ${id}, identifierPrefix: ${id}, children: <Application name=${id} /> })\n`,
          'pages/Home.tsx': `import { Typography } from 'antd'\nexport default function Home() { return <main style={{ padding: 24 }}><Typography.Title>${name}</Typography.Title></main> }\n`,
          'routers/index.tsx': `import Home from '../pages/Home'\nimport { normalizeRouteTree } from '@platform/navigation/routes'\nexport default normalizeRouteTree([{ path: '/', auth: false, element: <Home /> }])\n`,
          'routers/authRouter.tsx': `import type { PropsWithChildren } from 'react'\nexport default function AuthRouter({ children }: PropsWithChildren) { return <>{children}</> }\n`,
          ...(remote
            ? {
                'mfe/App.tsx': `import { AppStoreProvider } from '@app/model'\nimport { KeepAliveProvider } from '@platform/keep-alive'\nimport Home from '../pages/Home'\nexport default function RemoteApp() { return <AppStoreProvider projectId=${id}><KeepAliveProvider><Home /></KeepAliveProvider></AppStoreProvider> }\n`,
              }
            : {}),
        }
  const template = JSON.parse(fs.readFileSync(path.join(workspaceRoot, 'apps/admin/package.json'), 'utf8'))
  const appFiles = {
    'package.json': `${JSON.stringify(
      {
        name: `@pro-react-admin/${name}`,
        private: true,
        type: 'module',
        scripts: {
          dev: 'node ../../scripts/run-app.mjs dev',
          build: 'node ../../scripts/run-app.mjs build',
          typecheck: 'tsc6 --noEmit --project tsconfig.json',
        },
        dependencies: template.dependencies,
        devDependencies: template.devDependencies,
      },
      null,
      2
    )}\n`,
    'vite.config.ts': `process.env.PROJECT = ${JSON.stringify(name)}\nexport { default } from '../../build/vite/app.config.ts'\n`,
    'tsconfig.json': `${JSON.stringify({ extends: '../../tsconfig.json', include: ['src', 'vite.config.ts'] }, null, 2)}\n`,
    'index.html': fs.readFileSync(path.join(workspaceRoot, 'apps/admin/index.html'), 'utf8'),
  }
  const configFiles =
    preset === 'enterprise' ? { [`config/route-policy.${name}.json`]: enterpriseRoutePolicy(withAssistant) } : {}
  return { registry: next, files, appFiles, configFiles }
}

// Validate the entire destination and workspace edit before creating any files.
export function planProjectDestination(name, appDirectory, workspace) {
  try {
    fs.lstatSync(appDirectory)
    throw new Error(`Refusing to overwrite ${appDirectory}`)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const member = `  - apps/${name}`
  const newline = workspace.includes('\r\n') ? '\r\n' : '\n'
  const lines = workspace.split(newline)
  if (lines.includes(member)) throw new Error(`Workspace already contains apps/${name}`)
  const anchor = '  - apps/starter'
  const anchorIndex = lines.indexOf(anchor)
  if (anchorIndex < 0) throw new Error('Cannot register project: apps/starter is missing from pnpm-workspace.yaml')
  lines.splice(anchorIndex + 1, 0, member)
  return lines.join(newline)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, ...args] = process.argv.slice(2)
  const usage =
    'Usage: create-project.mjs <name> [--preset enterprise] [--with-assistant] [--remote --port 8083] [--dry-run]'
  if (!name) throw new Error(usage)
  let remote = false
  let dryRun = false
  let withAssistant = false
  let port
  let preset = 'blank'
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === '--remote') remote = true
    else if (arg === '--dry-run') dryRun = true
    else if (arg === '--with-assistant') withAssistant = true
    else if (arg === '--port' || arg === '--preset') {
      const value = args[++index]
      if (!value || value.startsWith('--')) throw new Error(usage)
      if (arg === '--port') port = Number(value)
      else preset = value
    } else throw new Error(usage)
  }
  const draft = createProjectDraft(name, { remote, port, preset, withAssistant })
  const appDirectory = path.resolve(workspaceRoot, 'apps', name)
  const directory = path.resolve(workspaceRoot, draft.registry.projects[name].sourceRoot)
  const workspaceFile = path.join(workspaceRoot, 'pnpm-workspace.yaml')
  const workspace = fs.readFileSync(workspaceFile, 'utf8')
  const nextWorkspace = planProjectDestination(name, appDirectory, workspace)
  if (dryRun)
    console.log(
      JSON.stringify(
        {
          project: draft.registry.projects[name],
          files: Object.keys(draft.files),
          configFiles: Object.keys(draft.configFiles ?? {}),
          remote: draft.registry.remotes.find((item) => item.name === name),
        },
        null,
        2
      )
    )
  else {
    for (const [relative, source] of Object.entries(draft.files)) {
      const output = path.join(directory, relative)
      fs.mkdirSync(path.dirname(output), { recursive: true })
      fs.writeFileSync(output, await format(source, { filepath: output }), { flag: 'wx' })
    }
    for (const [relative, source] of Object.entries(draft.appFiles)) {
      const output = path.join(appDirectory, relative)
      fs.mkdirSync(path.dirname(output), { recursive: true })
      fs.writeFileSync(output, source, { flag: 'wx' })
    }
    for (const [relative, source] of Object.entries(draft.configFiles ?? {})) {
      const output = path.join(workspaceRoot, relative)
      fs.mkdirSync(path.dirname(output), { recursive: true })
      fs.writeFileSync(output, source, { flag: 'wx' })
    }
    fs.writeFileSync(workspaceFile, nextWorkspace)
    fs.writeFileSync(registryFile, JSON.stringify(draft.registry, null, 2) + '\n')
    for (const script of [
      'sync-project-contracts.mjs',
      'sync-deployment-config.mjs',
      'generate-project-reference.mjs',
    ]) {
      const result = spawnSync(process.execPath, [path.join(workspaceRoot, 'scripts', script)], { stdio: 'inherit' })
      if (result.status !== 0) throw new Error(`${script} failed; fix the generated project before building`)
    }
    console.log(
      preset === 'enterprise'
        ? `Created ${name}. Run: pnpm install && pnpm --filter @pro-react-admin/admin-api dev && pnpm --filter @pro-react-admin/${name} dev`
        : `Created ${name}. Run: pnpm install && pnpm --filter @pro-react-admin/${name} dev`
    )
  }
}
