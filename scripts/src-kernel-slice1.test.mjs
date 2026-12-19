import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { workspaceRoot, registryFile } from '../config/project-registry.mjs'

test('placeholder entry and empty src dirs are gone', () => {
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src/index.tsx')), false)
  for (const dir of ['src/routers', 'src/config', 'src/lib', 'src/components/hooks/useOAuth']) {
    assert.equal(fs.existsSync(path.join(workspaceRoot, dir)), false)
  }
})

test('app html points at the app entry and registry moved to config', () => {
  for (const app of ['admin', 'showcase', 'shell', 'project-a', 'project-b']) {
    const html = fs.readFileSync(path.join(workspaceRoot, `apps/${app}/index.html`), 'utf8')
    assert.match(html, /src="\.\/src\/index\.tsx"/)
    assert.equal(html.includes('../../src/index.tsx'), false)
  }
  assert.equal(registryFile, path.join(workspaceRoot, 'config/project-registry.json'))
  assert.equal(fs.existsSync(path.join(workspaceRoot, 'src/projects/registry.json')), false)
})
