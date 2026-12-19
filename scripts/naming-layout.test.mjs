import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('canonical app directories exist and legacy directories are gone', () => {
  for (const dir of ['apps/admin-api', 'apps/admin-api-vercel', 'apps/project-a', 'apps/project-b', 'apps/storybook']) {
    assert.equal(fs.existsSync(path.join(root, dir)), true, dir)
  }
  for (const dir of [
    'apps/api',
    'apps/enterprise-api',
    'apps/projectA',
    'apps/projectB',
    'apps/docs',
    'api/server.js',
    'api/axios',
    'server/enterprise',
    'server/github-oauth.cjs',
  ]) {
    assert.equal(fs.existsSync(path.join(root, dir)), false, dir)
  }
  assert.equal(fs.existsSync(path.join(root, 'server/src/enterprise')), true)
  assert.equal(fs.existsSync(path.join(root, 'server/src/github-oauth.cjs')), true)
  assert.equal(fs.existsSync(path.join(root, 'api/github.js')), true)
})

test('canonical package names replace the old API package names', () => {
  const adminApi = JSON.parse(fs.readFileSync(path.join(root, 'apps/admin-api/package.json'), 'utf8'))
  const vercelApi = JSON.parse(fs.readFileSync(path.join(root, 'apps/admin-api-vercel/package.json'), 'utf8'))
  assert.equal(adminApi.name, '@pro-react-admin/admin-api')
  assert.equal(vercelApi.name, '@pro-react-admin/admin-api-vercel')
  assert.equal(vercelApi.dependencies['@pro-react-admin/admin-api'], 'workspace:*')
  assert.equal(vercelApi.dependencies.api, undefined)
})
