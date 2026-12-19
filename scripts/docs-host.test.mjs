import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('apps/storybook hosts Storybook and the root project no longer does', () => {
  const pkgPath = path.join(root, 'apps/storybook/package.json')
  assert.equal(fs.existsSync(pkgPath), true, 'apps/storybook/package.json missing')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  assert.equal(pkg.name, '@pro-react-admin/storybook')
  assert.equal(typeof pkg.scripts?.storybook, 'string')
  assert.equal(fs.existsSync(path.join(root, 'apps/storybook/.storybook')), true, 'apps/storybook/.storybook missing')
  assert.equal(fs.existsSync(path.join(root, '.storybook')), false, 'root .storybook still exists')
  assert.equal(fs.existsSync(path.join(root, 'apps/docs')), false, 'apps/docs still exists')
  assert.equal(fs.existsSync(path.join(root, 'apps/storybook/src')), false, 'apps/storybook should not invent an empty src/')

  const rootScripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts
  assert.equal(rootScripts.storybook, undefined)
  assert.equal(rootScripts['storybook:vite'], undefined)
  assert.equal(rootScripts['build-storybook'], undefined)
})
