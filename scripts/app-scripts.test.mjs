import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const apps = [
  'apps/admin',
  'apps/showcase',
  'apps/shell',
  'apps/project-a',
  'apps/project-b',
  'apps/admin-api',
  'apps/starter',
]

function readPackage(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath, 'package.json'), 'utf8'))
}

test('each app declares its own dev, build, and typecheck scripts', () => {
  for (const app of apps) {
    const pkg = readPackage(app)
    for (const script of ['dev', 'build', 'typecheck']) {
      assert.equal(typeof pkg.scripts?.[script], 'string', `${app} missing ${script}`)
      assert.doesNotMatch(pkg.scripts[script], /pnpm --dir \.\.\/\.\. run /, `${app} ${script} still delegates to the root`)
    }
  }
})

test('root package.json no longer starts or builds apps', () => {
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts
  for (const name of [
    'start',
    'start:web',
    'start:enterprise',
    'start:enterprise:full',
    'project:dev',
    'project:build',
    'dev',
    'dev:webpack',
    'dev:vite',
  ]) {
    assert.equal(scripts[name], undefined, name)
  }
})
