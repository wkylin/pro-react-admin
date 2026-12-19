import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const routingRoot = path.join(__dirname)
const modulesRoot = path.join(routingRoot, 'modules')

function readTree(directory: string): string {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) return [readTree(fullPath)]
      if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.test.tsx')) {
        return [readFileSync(fullPath, 'utf8')]
      }
      return []
    })
    .join('\n')
}

test('showcase routes do not include administration, terms, or privacy', () => {
  const source = [
    readFileSync(path.join(routingRoot, 'index.tsx'), 'utf8'),
    readTree(modulesRoot),
    readFileSync(path.join(routingRoot, 'config/publicRoutes.ts'), 'utf8'),
    readFileSync(path.join(routingRoot, 'config/lazyLoad.config.tsx'), 'utf8'),
  ].join('\n')

  expect(source).not.toMatch(/administration/)
  expect(source).not.toMatch(/['"]\/?terms['"]/)
  expect(source).not.toMatch(/['"]\/?privacy['"]/)
  expect(source).not.toMatch(/@pages\/terms|@pages\/privacy|@features\/administration|@admin/)
})

test('showcase entry pages do not link to administration, terms, or privacy', () => {
  const pages = [
    'pages/home/index.tsx',
    'pages/demo/index.tsx',
    'pages/accessPreview/index.tsx',
    'pages/signup/index.tsx',
  ].map((relativePath) => readFileSync(path.join(__dirname, '../..', relativePath), 'utf8'))

  for (const source of pages) {
    expect(source).not.toContain('/administration/users')
    expect(source).not.toContain('#/terms')
    expect(source).not.toContain('#/privacy')
  }
})
