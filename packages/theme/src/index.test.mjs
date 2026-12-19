import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceRoot = path.join(packageRoot, 'src')
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])
const importPattern =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g

function collectSourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) return collectSourceFiles(absolutePath)
    return sourceExtensions.has(path.extname(entry.name)) ? [absolutePath] : []
  })
}

test('theme package exports ProThemeProvider, hooks, createAdminTheme, LayoutMode and ThemeSettings', async () => {
  const indexPath = path.join(sourceRoot, 'index.ts')
  assert.equal(fs.existsSync(indexPath), true, 'packages/theme/src/index.ts must exist')

  const indexSource = fs.readFileSync(indexPath, 'utf8')
  for (const exportName of [
    'ProThemeProvider',
    'useProThemeContext',
    'useOptionalProThemeContext',
    'createAdminTheme',
    'LayoutMode',
    'ThemeSettings',
  ]) {
    assert.match(indexSource, new RegExp(`\\b${exportName}\\b`), `index.ts exports ${exportName}`)
  }

  const outfile = path.join(packageRoot, 'node_modules/.cache/theme-test/index.cjs')
  fs.mkdirSync(path.dirname(outfile), { recursive: true })
  await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/index.ts'],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime', 'antd'],
    loader: {
      '.css': 'empty',
      '.json': 'json',
    },
  })

  const themePackage = createRequire(outfile)(outfile)
  assert.equal(typeof themePackage.ProThemeProvider, 'function')
  assert.equal(typeof themePackage.useProThemeContext, 'function')
  assert.equal(typeof themePackage.useOptionalProThemeContext, 'function')
  assert.equal(typeof themePackage.createAdminTheme, 'function')
})

test('theme package source does not import app-shell or @app/model', () => {
  assert.equal(fs.existsSync(sourceRoot), true, 'packages/theme/src must exist')
  const files = collectSourceFiles(sourceRoot).filter((filePath) => !filePath.endsWith('.test.mjs'))
  assert.ok(files.length > 0, 'theme package has source files')

  const forbidden = []
  for (const filePath of files) {
    const source = fs.readFileSync(filePath, 'utf8')
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1] || match[2]
      if (
        specifier === '@app/model' ||
        specifier.startsWith('@app/model/') ||
        specifier === '@pro-react-admin/app-shell' ||
        specifier.startsWith('@pro-react-admin/app-shell/') ||
        specifier.includes('packages/app-shell') ||
        specifier.includes('app-shell')
      ) {
        forbidden.push(`${path.relative(packageRoot, filePath)} imports ${specifier}`)
      }
    }
    assert.equal(
      source.includes('useOptionalApplicationScope'),
      false,
      `${path.relative(packageRoot, filePath)} reads the shell store`
    )
  }

  assert.deepEqual(forbidden, [])
})

test('ProThemeProvider requires projectId and does not fall back to the shell store', () => {
  const hooksPath = path.join(sourceRoot, 'hooks.tsx')
  assert.equal(fs.existsSync(hooksPath), true, 'packages/theme/src/hooks.tsx must exist')
  const source = fs.readFileSync(hooksPath, 'utf8')
  assert.match(source, /projectId:\s*string/)
  assert.doesNotMatch(source, /projectId\?:/)
  assert.doesNotMatch(source, /useOptionalApplicationScope/)
  assert.match(source, /if\s*\(\s*!projectId\s*\)/)
})
