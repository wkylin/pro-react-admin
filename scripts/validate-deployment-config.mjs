import { loadProjectRegistry } from '../config/project-registry.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readConfig = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const configs = Object.fromEntries(
  [
    'vercel.json',
    'vercel.enterprise.json',
    'vercel.mfe.json',
    'vercel.shell.json',
    'vercel.projectA.json',
    'vercel.projectB.json',
    'vercel.storybook.json',
  ].map((file) => [file, readConfig(file)])
)
const packageJson = readConfig('package.json')
const registry = loadProjectRegistry()
const rootVercel = configs['vercel.json']
if ('buildCommand' in rootVercel || 'outputDirectory' in rootVercel) {
  throw new Error('vercel.json must not override the build and output settings shared by multiple Vercel projects')
}
const enterpriseVercel = configs['vercel.enterprise.json']
if (
  enterpriseVercel.version !== 2 ||
  enterpriseVercel.framework !== null ||
  enterpriseVercel.rewrites ||
  enterpriseVercel.headers
) {
  throw new Error('vercel.enterprise.json must leave routes and headers to the prepared Enterprise output')
}
const ignored = new Set(fs.readFileSync(path.join(root, '.vercelignore'), 'utf8').split(/\r?\n/))
for (const rule of ['api/*', '!api/github.js', '!api/package.json']) {
  if (!ignored.has(rule)) throw new Error(`.vercelignore must contain ${rule}`)
}
if (fs.existsSync(path.join(root, 'api/enterprise'))) {
  throw new Error('Enterprise service modules must stay outside root api/ to avoid Vercel Function discovery')
}

function headersFor(config, source) {
  return config.headers?.find((rule) => rule.source === source)?.headers || []
}

function assertHeader(configName, config, source, key, includes) {
  const value = headersFor(config, source).find((header) => header.key.toLowerCase() === key.toLowerCase())?.value || ''
  if (!value.includes(includes)) throw new Error(`${configName}: ${source} must set ${key} containing "${includes}"`)
}

function assertNoCache(configName, config, source) {
  assertHeader(configName, config, source, 'Cache-Control', 'no-store')
  assertHeader(configName, config, source, 'Access-Control-Allow-Origin', '*')
}

const expectedInstallCommand = 'corepack pnpm@11 install --frozen-lockfile'
for (const file of [
  'vercel.json',
  'vercel.mfe.json',
  'vercel.shell.json',
  'vercel.projectA.json',
  'vercel.projectB.json',
  'vercel.storybook.json',
]) {
  if (configs[file].installCommand !== expectedInstallCommand) {
    throw new Error(`${file} installCommand must run pnpm 11 through Corepack (${expectedInstallCommand})`)
  }
  if (configs[file].functions?.['api/**/*.js']?.installCommand !== '') {
    throw new Error(
      `${file} must skip the separate API function install (functions["api/**/*.js"].installCommand = "")`
    )
  }
}

const aggregate = configs['vercel.mfe.json']
if (aggregate.buildCommand !== 'node scripts/build-mfe.mjs' || aggregate.outputDirectory !== 'dist-vercel') {
  throw new Error('vercel.mfe.json must build scripts/build-mfe.mjs into dist-vercel')
}
if (packageJson.scripts['vercel-build'] !== 'node scripts/build-mfe.mjs') {
  throw new Error('package.json vercel-build script no longer matches the aggregate deployment configuration')
}
for (const name of [
  'build:mf:shell',
  'build:mf:projectA',
  'build:mf:projectB',
  'build:mf:projectA:standalone',
  'build:mf:projectB:standalone',
  'build:production:projectA',
  'build:production:projectB',
]) {
  const script = packageJson.scripts[name]
  if (!script) throw new Error(`package.json is missing Vercel build script ${name}`)
  if (!script.includes('corepack pnpm@11') || /(^|\s)pnpm\s/.test(script.replaceAll('corepack pnpm@11', ''))) {
    throw new Error(
      `package.json ${name} must invoke pnpm 11 through Corepack so Vercel Build uses the required version`
    )
  }
}

for (const [configName, config] of [
  ['vercel.json', configs['vercel.json']],
  ['vercel.mfe.json', aggregate],
]) {
  for (const source of [
    '',
    ...registry.remotes.map((remote) => remote.prodPath.replace(/\/remoteEntry\.js$/, '')),
  ].flatMap((base) => [`${base}/remoteEntry.js`, `${base}/remote-manifest.json`])) {
    assertNoCache(configName, config, source)
  }
  for (const source of [
    '/static/(.*)',
    ...registry.remotes.map((remote) => remote.prodPath.replace(/remoteEntry\.js$/, 'static/(.*)')),
  ]) {
    assertHeader(configName, config, source, 'Cache-Control', 'immutable')
  }
}

for (const name of ['shell', 'projectA', 'projectB']) {
  const file = `vercel.${name}.json`
  const config = configs[file]
  const projectKey = name === 'projectA' ? 'project-a' : name === 'projectB' ? 'project-b' : name
  const expectedCommand =
    name === 'shell'
      ? 'BUILD_TOOL=webpack corepack pnpm@11 --filter @pro-react-admin/shell build'
      : `BUILD_TOOL=webpack corepack pnpm@11 --filter @pro-react-admin/${projectKey} build -- --standalone`
  const expectedOutput = registry.projects[projectKey].output
  if (config.buildCommand !== expectedCommand) {
    throw new Error(`${file} build command does not match the app build (${expectedCommand})`)
  }
  if (config.outputDirectory !== expectedOutput) throw new Error(`${file} outputDirectory must be ${expectedOutput}`)
  assertHeader(file, config, '/static/(.*)', 'Cache-Control', 'immutable')
  if (name !== 'shell') {
    assertNoCache(file, config, '/remoteEntry.js')
    assertNoCache(file, config, '/remote-manifest.json')
  }
}

console.log('[deployment-config] Vercel build outputs, Remote cache/CORS, and hashed asset policies are consistent')
