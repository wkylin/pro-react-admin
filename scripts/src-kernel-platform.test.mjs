import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { workspaceRoot } from '../config/project-registry.mjs'

test('src/platform is gone and packages/platform still exports the React-free kernel', () => {
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src/platform')), false)
  const indexSource = fs.readFileSync(path.join(workspaceRoot, 'packages/platform/src/index.ts'), 'utf8')
  assert.match(indexSource, /\bnormalizeRouteTree\b/)
  assert.match(indexSource, /\bcreateModuleRegistry\b/)
  assert.match(indexSource, /\bcreateMfeBridge\b/)
  assert.match(indexSource, /\bsatisfiesVersionRange\b/)
  assert.equal(/from ['"]react['"]/.test(indexSource), false)
})
