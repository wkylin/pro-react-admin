import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { workspaceRoot } from '../config/project-registry.mjs'

const readText = (relativePath) => fs.readFileSync(path.join(workspaceRoot, relativePath), 'utf8')
const readJson = (relativePath) => {
  const text = readText(relativePath)
  if (relativePath.endsWith('tsconfig.json') || relativePath.includes('tsconfig.')) {
    const parsed = ts.parseConfigFileTextToJson(relativePath, text)
    if (parsed.error) throw new Error(ts.flattenDiagnosticMessageText(parsed.error.messageText, '\n'))
    return parsed.config
  }
  return JSON.parse(text)
}

test('lint scripts cover moved auth and data sources', () => {
  const scripts = readJson('package.json').scripts
  for (const name of ['eslint', 'eslint:fix', 'lint:errors', 'prettier:check', 'prettier:fix']) {
    assert.match(scripts[name], /packages\/auth\/src/)
    assert.match(scripts[name], /packages\/data\/src/)
  }
})

test('root typecheck includes moved auth and data sources', () => {
  const tsconfig = readJson('tsconfig.json')
  assert.ok(tsconfig.include.includes('packages/auth/src'))
  assert.ok(tsconfig.include.includes('packages/data/src'))
})

test('auth and data package configs keep isomorphic builds and browser type coverage', () => {
  const authTsconfig = readJson('packages/auth/tsconfig.json')
  const dataTsconfig = readJson('packages/data/tsconfig.json')
  const authBuild = readJson('packages/auth/tsconfig.build.json')
  const dataBuild = readJson('packages/data/tsconfig.build.json')
  const authPackage = readJson('packages/auth/package.json')
  const dataPackage = readJson('packages/data/package.json')

  assert.ok(authTsconfig.exclude?.some((entry) => entry.includes('test')))
  assert.ok(dataTsconfig.exclude?.some((entry) => entry.includes('test')))
  assert.deepEqual(authBuild.include, ['src/index.ts', 'src/accessDecision.ts', 'src/evaluator.ts'])
  assert.deepEqual(dataBuild.include, [
    'src/index.ts',
    'src/cache.ts',
    'src/memoryProvider.ts',
    'src/restProvider.ts',
    'src/types.ts',
  ])
  assert.match(authPackage.scripts.typecheck, /tsconfig\.browser\.json/)
  assert.match(dataPackage.scripts.typecheck, /tsconfig\.browser\.json/)
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'packages/auth/tsconfig.browser.json')), true)
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'packages/data/tsconfig.browser.json')), true)
})

test('story validation scans moved showcase and app-shell components', () => {
  const source = readText('scripts/validate-stories.mjs')
  assert.match(source, /apps\/showcase\/src\/components/)
  assert.match(source, /packages\/app-shell\/src\/components/)
  assert.equal(source.includes("'src/components/stateless'"), false)
  assert.equal(source.includes("'src/components/stateful'"), false)
})

test('user-facing docs and showcase pages no longer name deleted root src paths', () => {
  const files = [
    'docs/development/CRM_DEMO.md',
    'docs/development/GETTING_STARTED.md',
    'docs/development/SRC_DIRECTORY_GUIDE.md',
    'docs/development/ROOT_DIRECTORY.md',
    'docs/development/BUILD.md',
    'docs/development/MULTI_PROJECT.md',
    'docs/development/PAGE_PATTERNS.md',
    'docs/architecture/ARCHITECTURE.md',
    'docs/architecture/TARGET_APPS.md',
    'apps/showcase/src/pages/build/webpack/index.tsx',
    'apps/showcase/src/pages/svgViewer/index.tsx',
    'apps/showcase/src/pages/svgViewer/architectureData.ts',
  ]
  const stale = [
    /(?:^|[^\w./-])src\/projects\/registry\.json/,
    /(?:^|[^\w./-])src\/platform\//,
    /(?:^|[^\w./-])src\/i18n\//,
    /(?:^|[^\w./-])src\/theme(?:\.tsx|\/)/,
    /(?:^|[^\w./-])src\/components/,
    /(?:^|[^\w./-])src\/index\.tsx/,
    /根 `src\/`/,
    /业务代码在 `src\/`/,
  ]

  for (const file of files) {
    const source = readText(file)
    for (const pattern of stale) {
      assert.equal(pattern.test(source), false, `${file} still matches ${pattern}`)
    }
  }
})
