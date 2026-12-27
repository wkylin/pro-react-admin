import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('business-ui exports BusinessPage, FixTabPanel, ScrollProgressBar and CRUD primitives', async () => {
  const outfile = path.join(packageRoot, 'node_modules/.cache/business-ui-test/index.cjs')
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/index.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    alias: {
      '@wui': path.resolve(packageRoot, '../wui-react/src'),
    },
    external: ['react', 'react-dom', 'react/jsx-runtime', 'antd', 'react-router-dom', '@ant-design/icons'],
    loader: {
      '.less': 'empty',
      '.css': 'empty',
      '.svg': 'empty',
    },
  })

  const businessUi = createRequire(outfile)(outfile)
  const isComponent = (value) =>
    typeof value === 'function' || (typeof value === 'object' && value !== null && typeof value.render === 'function')
  assert.equal(isComponent(businessUi.BusinessPage), true)
  assert.equal(isComponent(businessUi.FixTabPanel), true)
  assert.equal(isComponent(businessUi.ScrollProgressBar), true)
  assert.equal(isComponent(businessUi.ResourceListPage), true)
  assert.equal(isComponent(businessUi.ResourceFormModal), true)
  assert.equal(isComponent(businessUi.ResourceFormDrawer), true)
  assert.equal(isComponent(businessUi.ResourceStepForm), true)
  assert.equal(isComponent(businessUi.ResourceDetailPage), true)
  assert.equal(typeof businessUi.useDirtyFormGuard, 'function')
})

test('column settings panel follows theme surface tokens', () => {
  const page = fs.readFileSync(path.join(packageRoot, 'src/ResourceListPage.tsx'), 'utf8')
  const styles = fs.readFileSync(path.join(packageRoot, 'src/ResourceListPage.module.less'), 'utf8')
  assert.match(page, /className=\{styles\.columnPanel\}/)
  assert.doesNotMatch(page, /--ant-color-bg-elevated/)
  assert.match(styles, /background:\s*var\(--wui-bg-elevated/)
  assert.match(styles, /color:\s*var\(--wui-text-primary/)
})
