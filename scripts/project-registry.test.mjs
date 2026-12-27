import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  loadProjectRegistry,
  validateProjectRegistry,
  resolveProject,
  createBuildPlan,
  workspaceRoot,
  registryFile,
} from '../config/project-registry.mjs'
const registry = loadProjectRegistry()
test('registry file lives in config', () => {
  assert.equal(registryFile, path.join(workspaceRoot, 'config/project-registry.json'))
})
test('development, build and preview share registered output paths', () => {
  const changed = structuredClone(registry)
  changed.projects['project-b'].output = 'artifacts/customer-console'
  validateProjectRegistry(changed)
  assert.equal(
    createBuildPlan('build', 'project-b', {}, changed).selected.output,
    resolveProject('project-b', changed).output
  )
  assert.ok(resolveProject('project-b', changed).output.endsWith('/artifacts/customer-console'))
})
test('project source paths resolve from the workspace root and reject escapes', () => {
  const changed = structuredClone(registry)
  changed.projects.admin = {
    sourceRoot: 'apps/admin/src',
    entry: 'index.tsx',
    routers: 'routers',
    mfeExpose: 'mfe/App.tsx',
    output: 'dist-admin',
  }
  validateProjectRegistry(changed)
  const project = resolveProject('admin', changed)
  assert.equal(project.sourceRoot, path.join(workspaceRoot, 'apps/admin/src'))
  assert.equal(project.entry, path.join(workspaceRoot, 'apps/admin/src/index.tsx'))
  assert.equal(project.routers, path.join(workspaceRoot, 'apps/admin/src/routers'))
  assert.equal(project.mfeExpose, path.join(workspaceRoot, 'apps/admin/src/mfe/App.tsx'))

  for (const sourceRoot of [path.resolve(workspaceRoot, 'apps/admin/src'), '../outside']) {
    const invalid = structuredClone(changed)
    invalid.projects.admin.sourceRoot = sourceRoot
    assert.throws(() => resolveProject('admin', invalid))
    assert.throws(() => validateProjectRegistry(invalid))
  }
})
test('rejects traversal, source output, overlapping output and duplicate remote ports', () => {
  for (const output of ['.', 'src', '../dist', 'dist/../src']) {
    const changed = structuredClone(registry)
    changed.projects.showcase.output = output
    assert.throws(() => validateProjectRegistry(changed))
  }
  const overlap = structuredClone(registry)
  overlap.projects['project-b'].output = 'dist-projectA/nested'
  assert.throws(() => validateProjectRegistry(overlap), /Overlapping/)
  const ports = structuredClone(registry)
  ports.remotes[1].devPort = ports.remotes[0].devPort
  ports.remotes[1].devUrl = ports.remotes[0].devUrl
  assert.throws(() => validateProjectRegistry(ports), /Duplicate/)
  const unsupportedAuthentication = structuredClone(registry)
  unsupportedAuthentication.projects['project-b'].authentication = 'demo'
  assert.throws(() => validateProjectRegistry(unsupportedAuthentication), /Unsupported authentication/)
  const unsupportedBuildTool = structuredClone(registry)
  unsupportedBuildTool.projects['project-b'].defaultBuildTool = 'rollup'
  assert.throws(() => validateProjectRegistry(unsupportedBuildTool), /Unsupported default build tool/)
})
test('MFE plans preserve explicit URL overrides and default remote public paths', () => {
  assert.equal(createBuildPlan('mfe-build', 'project-b', {}, registry).env.PUBLIC_URL, '/projectB/')
  assert.equal(createBuildPlan('mfe-build-standalone', 'project-b', {}, registry).env.PUBLIC_URL, '/')
  assert.equal(
    createBuildPlan('mfe-dev', 'shell', { MFE_PROJECTA_URL: 'http://localhost:9000/remoteEntry.js' }, registry).env
      .MFE_PROJECTA_URL,
    'http://localhost:9000/remoteEntry.js'
  )
  assert.equal(createBuildPlan('build', 'showcase', { MFE_ROLE: 'remote' }, registry).env.MFE_ROLE, undefined)
  assert.throws(() => createBuildPlan('mfe-build', 'showcase', {}, registry), /not a registered/)
  assert.throws(() => resolveProject('unknown', registry), /Unknown project/)
})

test('build plans select either bundler without changing project or MFE contracts', () => {
  const webpack = createBuildPlan('mfe-build', 'project-a', {}, registry)
  const vite = createBuildPlan('mfe-build', 'project-a', { BUILD_TOOL: 'vite' }, registry)
  assert.equal(webpack.bundler, 'webpack')
  assert.equal(webpack.output, 'dist-projectA')
  assert.match(webpack.args.join(' '), /webpack\.prod\.js/)
  assert.equal(vite.bundler, 'vite')
  assert.equal(vite.output, 'dist-vite-projectA')
  assert.deepEqual(vite.args, ['build', '--config', './build/vite/app.config.ts'])
  assert.deepEqual(createBuildPlan('build', 'showcase', { BUILD_TOOL: 'vite', BUILD_GOAL: 'dev' }, registry).args, [
    'build',
    '--config',
    './build/vite/app.config.ts',
    '--mode',
    'dev',
  ])
  assert.equal(vite.env.PUBLIC_URL, webpack.env.PUBLIC_URL)
  assert.equal(vite.env.MFE_ROLE, webpack.env.MFE_ROLE)
  assert.deepEqual(
    createBuildPlan('dev', 'admin', { BUILD_TOOL: 'vite', HOST: '127.0.0.1' }, registry).args.slice(0, 2),
    ['--host', '127.0.0.1']
  )
  assert.equal(
    createBuildPlan('build', 'showcase', { BUILD_TOOL: 'vite', VITE_OUT_DIR: 'dist-pages' }, registry).output,
    'dist-pages'
  )
  assert.throws(() => createBuildPlan('build', 'showcase', { BUILD_TOOL: 'rollup' }, registry), /Unknown build tool/)
})

test('project scaffolding creates a registered standalone and remote without hand edits', async () => {
  const { createProjectDraft } = await import('./create-project.mjs')
  const standalone = createProjectDraft('customer', {}, registry)
  assert.equal(standalone.registry.projects.customer.output, 'dist-customer')
  assert.ok(standalone.files['routers/index.tsx'].includes('normalizeRouteTree'))
  const remote = createProjectDraft('billing', { remote: true, port: 8083 }, registry)
  assert.ok(remote.files['mfe/App.tsx'].includes('AppStoreProvider'))
  assert.equal(remote.registry.remotes.at(-1).envKey, 'MFE_BILLING_URL')
  assert.throws(() => createProjectDraft('billing', { remote: true, port: 8081 }, registry), /Duplicate/)
  assert.throws(() => createProjectDraft('../escape', {}, registry))
})

test('project scaffolding checks its destination and workspace before writing', async (t) => {
  const { planProjectDestination } = await import('./create-project.mjs')
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'project-scaffold-'))
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }))
  const destination = path.join(temporary, 'customer')
  const workspace = 'packages:\n  - apps/starter\n  - apps/admin\n'
  assert.equal(
    planProjectDestination('customer', destination, workspace),
    'packages:\n  - apps/starter\n  - apps/customer\n  - apps/admin\n'
  )
  assert.equal(
    planProjectDestination('customer', destination, 'packages:\r\n  - apps/starter'),
    'packages:\r\n  - apps/starter\r\n  - apps/customer'
  )
  assert.throws(() => planProjectDestination('customer', destination, 'packages:\n  - apps/admin\n'), /missing/)
  assert.throws(
    () => planProjectDestination('customer', destination, workspace + '  - apps/customer\n'),
    /already contains/
  )
  assert.equal(fs.existsSync(destination), false)

  fs.mkdirSync(destination)
  fs.writeFileSync(path.join(destination, 'README.md'), 'existing content')
  assert.throws(() => planProjectDestination('customer', destination, workspace), /Refusing to overwrite/)
  assert.equal(fs.readFileSync(path.join(destination, 'README.md'), 'utf8'), 'existing content')
  assert.equal(fs.existsSync(path.join(destination, 'src')), false)

  fs.rmSync(destination, { recursive: true })
  fs.symlinkSync(path.join(temporary, 'missing'), destination)
  assert.throws(() => planProjectDestination('customer', destination, workspace), /Refusing to overwrite/)
})

test('enterprise preset creates a protected, tenant-backed Vite starter', async () => {
  const { createProjectDraft } = await import('./create-project.mjs')
  const builtIn = createBuildPlan('build', 'admin', {}, registry)
  assert.equal(builtIn.bundler, 'webpack')
  assert.equal(builtIn.env.REACT_APP_USE_MOCK, 'false')
  const starter = createProjectDraft('customerAdmin', { preset: 'enterprise' }, registry)
  const project = starter.registry.projects.customerAdmin
  assert.equal(project.authentication, 'enterprise')
  assert.equal(project.defaultBuildTool, 'vite')
  assert.equal(typeof starter.appFiles?.['package.json'], 'string')
  const generated = JSON.parse(starter.appFiles['package.json'])
  for (const script of ['dev', 'build', 'typecheck']) {
    assert.equal(typeof generated.scripts?.[script], 'string', `generated app missing ${script}`)
    assert.doesNotMatch(generated.scripts[script], /pnpm --dir \.\.\/\.\. run /)
  }
  assert.match(starter.appFiles['vite.config.ts'], /PROJECT = "customerAdmin"/)
  assert.match(starter.files['index.tsx'], /@pro-react-admin\/app-shell/)
  assert.doesNotMatch(starter.files['index.tsx'], /@app\/bootstrap/)
  assert.match(starter.files['routers/index.tsx'], /<ProtectedRoute>/)
  assert.match(starter.files['routers/index.tsx'], /administrationModules\.routes/)
  assert.match(starter.files['routers/index.tsx'], /@pro-react-admin\/app-shell/)
  assert.doesNotMatch(starter.files['routers/index.tsx'], /@pages\/signin|@pages\/terms|@pages\/privacy|@app\/routing/)
  assert.match(starter.files['routers/authRouter.tsx'], /AuthRouter/)
  assert.doesNotMatch(starter.files['routers/authRouter.tsx'], /AuthRouterBase|@app\/routing/)
  assert.match(starter.files['modules.ts'], /@admin\/features\/administration\/module/)
  assert.doesNotMatch(starter.files['modules.ts'], /@admin\/features\/assistant\/module/)
  assert.match(starter.files['modules.ts'], /recordsModule/)
  assert.match(starter.files['features/records/routes.tsx'], /path: 'records'/)
  assert.match(starter.files['routers/authRouter.tsx'], /AccessGate/)
  assert.match(starter.files['observability.ts'], /reportClientError/)
  assert.equal(typeof starter.configFiles?.['config/route-policy.customerAdmin.json'], 'string')
  assert.match(starter.configFiles['config/route-policy.customerAdmin.json'], /"\/records"/)
  assert.doesNotMatch(starter.configFiles['config/route-policy.customerAdmin.json'], /"\/assistant"/)
  const withAssistant = createProjectDraft(
    'customerAdminAssist',
    { preset: 'enterprise', withAssistant: true },
    registry
  )
  assert.match(withAssistant.files['modules.ts'], /@admin\/features\/assistant\/module/)
  assert.match(withAssistant.configFiles['config/route-policy.customerAdminAssist.json'], /"\/assistant"/)
  assert.match(starter.files['pages/Home.tsx'], /@admin\/features\/administration\/pages\/HomePage/)
  assert.doesNotMatch(Object.values(starter.files).join('\n'), /salesModule|@features\/administration|@app\/bootstrap/)
  assert.match(starter.files['routers/index.tsx'], /path: 'signin', name: 'Sign in', auth: false/)
  const remote = createProjectDraft('customerRemote', { preset: 'enterprise', remote: true, port: 8083 }, registry)
  assert.equal(remote.registry.projects.customerRemote.mfeExpose, 'mfe/App.tsx')
  assert.match(remote.files['mfe/App.tsx'], /RemoteApp/)
  const dev = createBuildPlan('dev', 'customerAdmin', {}, starter.registry)
  assert.equal(dev.bundler, 'vite')
  assert.equal(dev.env.REACT_APP_USE_MOCK, 'false')
  assert.equal(createBuildPlan('build', 'customerAdmin', {}, starter.registry).env.REACT_APP_USE_MOCK, 'false')
  assert.equal(
    createBuildPlan('dev', 'customerAdmin', { REACT_APP_USE_MOCK: 'true' }, starter.registry).env.REACT_APP_USE_MOCK,
    'true'
  )
  assert.throws(() => createProjectDraft('invalidPreset', { preset: 'unknown' }, registry), /preset/i)
  assert.throws(() => createProjectDraft('invalidAssist', { withAssistant: true }, registry), /assistant/i)
})

test('registry uses application names and keeps remote runtime contracts', () => {
  assert.equal(resolveProject().name, 'showcase')
  assert.equal(resolveProject('project-a').sourceRoot, path.join(workspaceRoot, 'apps/project-a/src'))
  assert.equal(resolveProject('project-b').sourceRoot, path.join(workspaceRoot, 'apps/project-b/src'))
  assert.equal(resolveProject('admin').sourceRoot, path.join(workspaceRoot, 'apps/admin/src'))
  assert.equal(registry.remotes[0].name, 'projectA')
  assert.equal(registry.remotes[0].project, 'project-a')
  assert.equal(registry.remotes[1].name, 'projectB')
  assert.equal(registry.remotes[1].project, 'project-b')
  assert.equal(createBuildPlan('mfe-build', 'project-a', {}, registry).env.PUBLIC_URL, '/projectA/')
  assert.throws(() => resolveProject('default', registry), /Unknown project/)
  assert.throws(() => resolveProject('enterprise', registry), /Unknown project/)
  assert.throws(() => resolveProject('projectA', registry), /Unknown project/)
})

test('shared application aliases stay fixed when the selected project router changes', async () => {
  const { createPathAliases } = await import('../build/aliases.js')
  const { workspaceRoot } = await import('../config/project-registry.mjs')
  const enterprise = resolveProject('admin', registry)
  const aliases = createPathAliases(workspaceRoot, { '@routers': enterprise.routers })
  assert.equal(aliases['@app'], path.join(workspaceRoot, 'packages/app-shell/src'))
  assert.equal(aliases['@admin'], path.join(workspaceRoot, 'apps/admin/src'))
  assert.equal(aliases['@routers'], path.join(workspaceRoot, 'apps/admin/src/routers'))
  assert.equal(enterprise.sourceRoot, path.join(workspaceRoot, 'apps/admin/src'))
})
