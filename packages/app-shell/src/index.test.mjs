import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(packageRoot, '../..')
const aliases = JSON.parse(fs.readFileSync(path.join(repoRoot, 'config/path-aliases.json'), 'utf8'))

const stubAppGraph = {
  name: 'stub-app-graph',
  setup(buildApi) {
    buildApi.onResolve({ filter: /^(@routers|@pages|@app\/routing|@features|@admin)(\/|$)/ }, (args) => ({
      path: args.path,
      namespace: 'stub-app-graph',
    }))
    buildApi.onLoad({ filter: /.*/, namespace: 'stub-app-graph' }, () => ({
      contents: 'export default []; export const RouteHandle = {};',
      loader: 'js',
    }))
  },
}

test('app-shell exports renderApp and AdminLayout', async () => {
  const outfile = path.join(packageRoot, 'node_modules/.cache/app-shell-test/index.cjs')
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  const result = await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/index.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    metafile: true,
    plugins: [stubAppGraph],
    alias: Object.fromEntries(
      Object.entries(aliases).map(([alias, target]) => [alias, path.resolve(repoRoot, target)])
    ),
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    loader: {
      '.less': 'empty',
      '.css': 'empty',
      '.svg': 'empty',
      '.png': 'empty',
      '.jpg': 'empty',
      '.webp': 'empty',
      '.mp3': 'empty',
      '.mp4': 'empty',
      '.md': 'empty',
    },
  })

  const output = Object.values(result.metafile.outputs).find((entry) => entry.entryPoint === 'src/index.ts')
  assert.ok(output, 'bundled app-shell entry')
  const bundled = fs.readFileSync(outfile, 'utf8')
  assert.match(bundled, /\brenderApp\b/)
  assert.match(bundled, /\bAdminLayout\b/)
  assert.match(bundled, /module\.exports = \{[\s\S]*\brenderApp\b[\s\S]*\}/)
  assert.match(bundled, /module\.exports = \{[\s\S]*\bAdminLayout\b[\s\S]*\}/)
})

test('app-shell exports ProtectedRoute and SettingDrawer and does not bundle repo src/', async () => {
  const outfile = path.join(packageRoot, 'node_modules/.cache/app-shell-test/boundary.cjs')
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  const result = await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/index.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    metafile: true,
    plugins: [stubAppGraph],
    alias: Object.fromEntries(
      Object.entries(aliases).map(([alias, target]) => [alias, path.resolve(repoRoot, target)])
    ),
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    loader: {
      '.less': 'empty',
      '.css': 'empty',
      '.svg': 'empty',
      '.png': 'empty',
      '.jpg': 'empty',
      '.webp': 'empty',
      '.mp3': 'empty',
      '.mp4': 'empty',
      '.md': 'empty',
    },
  })

  const movedSrcPrefixes = [
    'src/app/model/',
    'src/theme.tsx',
    'src/theme/',
    'src/styles/action-links.css',
    'src/platform/auth/pages/signin/',
    'src/platform/auth/components/',
    'src/components/stateless/NoMatch/',
    'src/components/stateless/SettingDrawer/',
    'src/components/stateless/ScrollToTop/',
    'src/components/stateless/SafeLink/',
    'src/components/hooks/useRemoveGlobalLoader',
    'src/shared/lib/publicFn/',
    'src/assets/images/pro-logo.png',
    'src/assets/svg/light.svg',
    'src/assets/svg/dark.svg',
  ]
  const bundledMovedSrc = Object.keys(result.metafile.inputs).filter((input) => {
    const relative = path.relative(repoRoot, path.resolve(packageRoot, input)).split(path.sep).join('/')
    return movedSrcPrefixes.some((prefix) => relative === prefix.replace(/\/$/, '') || relative.startsWith(prefix))
  })
  assert.deepEqual(bundledMovedSrc, [], `app-shell still bundled moved src/: ${bundledMovedSrc.join(', ')}`)

  const indexSource = fs.readFileSync(path.join(packageRoot, 'src/index.ts'), 'utf8')
  assert.match(indexSource, /\bProtectedRoute\b/)
  assert.match(indexSource, /\bSettingDrawer\b/)
  assert.match(indexSource, /\bProThemeIndex\b/)

  const bundled = fs.readFileSync(outfile, 'utf8')
  assert.match(bundled, /\bProtectedRoute\b/)
  assert.match(bundled, /\bSettingDrawer\b/)
  assert.match(bundled, /\bProThemeIndex\b/)
})
