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

test('i18n package exports an i18n instance with changeLanguage and a LanguageSwitcher component', async () => {
  const indexPath = path.join(sourceRoot, 'index.ts')
  assert.equal(fs.existsSync(indexPath), true, 'packages/i18n/src/index.ts must exist')

  const indexSource = fs.readFileSync(indexPath, 'utf8')
  assert.match(indexSource, /\bLanguageSwitcher\b/, 'index.ts exports LanguageSwitcher')
  assert.match(indexSource, /\bdefault\b/, 'index.ts default-exports the i18n instance')

  const outfile = path.join(packageRoot, 'node_modules/.cache/i18n-test/index.cjs')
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
    external: ['react', 'react-dom', 'react/jsx-runtime', 'react-i18next'],
    loader: {
      '.css': 'empty',
      '.less': 'empty',
      '.svg': 'empty',
    },
  })

  const i18nPackage = createRequire(outfile)(outfile)
  const instance = i18nPackage.default ?? i18nPackage
  assert.equal(typeof instance.changeLanguage, 'function')
  const isComponent = (value) =>
    typeof value === 'function' || (typeof value === 'object' && value !== null && typeof value.render === 'function')
  assert.equal(isComponent(i18nPackage.LanguageSwitcher), true)
})

test('i18n package source does not import app-shell', () => {
  assert.equal(fs.existsSync(sourceRoot), true, 'packages/i18n/src must exist')
  const files = collectSourceFiles(sourceRoot).filter((filePath) => !filePath.endsWith('.test.mjs'))
  assert.ok(files.length > 0, 'i18n package has source files')

  const forbidden = []
  for (const filePath of files) {
    const source = fs.readFileSync(filePath, 'utf8')
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1] || match[2]
      if (
        specifier === '@pro-react-admin/app-shell' ||
        specifier.startsWith('@pro-react-admin/app-shell/') ||
        specifier.includes('packages/app-shell') ||
        specifier.includes('app-shell')
      ) {
        forbidden.push(`${path.relative(packageRoot, filePath)} imports ${specifier}`)
      }
    }
  }

  assert.deepEqual(forbidden, [])
})
