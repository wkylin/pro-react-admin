import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('business-ui exports BusinessPage, FixTabPanel and ScrollProgressBar', async () => {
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
    external: ['react', 'react-dom', 'react/jsx-runtime'],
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
})
