import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { workspaceRoot } from '../config/project-registry.mjs'

test('root src is gone and starter stays independent of theme and i18n packages', () => {
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src')), false)
  const starter = JSON.parse(fs.readFileSync(path.join(workspaceRoot, 'apps/starter/package.json'), 'utf8'))
  assert.equal(starter.dependencies['@pro-react-admin/theme'], undefined)
  assert.equal(starter.dependencies['@pro-react-admin/i18n'], undefined)
  assert.equal(starter.dependencies['@pro-react-admin/app-shell'], undefined)
})
