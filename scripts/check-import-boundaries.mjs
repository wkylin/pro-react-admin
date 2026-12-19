import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packageSourceRoot = path.join(root, 'packages/wui-react/src')
const contractsSourceRoot = path.join(root, 'packages/contracts/src')
const authSourceRoot = path.join(root, 'packages/auth/src')
const dataSourceRoot = path.join(root, 'packages/data/src')
const platformSourceRoot = path.join(root, 'packages/platform/src')
const businessUiSourceRoot = path.join(root, 'packages/business-ui/src')
const appShellSourceRoot = path.join(root, 'packages/app-shell/src')
const i18nSourceRoot = path.join(root, 'packages/i18n/src')
const themeSourceRoot = path.join(root, 'packages/theme/src')
const starterSourceRoot = path.join(root, 'apps/starter/src')
const aliases = JSON.parse(fs.readFileSync(path.join(root, 'config/path-aliases.json'), 'utf8'))
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])
const layerRules = [
  {
    name: 'wui-react package',
    directory: packageSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/'],
  },
  {
    name: 'contracts package',
    directory: contractsSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/wui-react/', 'packages/auth/', 'packages/data/', 'packages/platform/'],
  },
  {
    name: 'auth package',
    directory: authSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/wui-react/', 'packages/platform/'],
  },
  {
    name: 'data package',
    directory: dataSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/wui-react/', 'packages/auth/', 'packages/platform/'],
  },
  {
    name: 'platform package',
    directory: platformSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/wui-react/', 'packages/auth/', 'packages/data/'],
  },
  {
    name: 'business-ui package',
    directory: businessUiSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/'],
  },
  {
    name: 'app-shell package',
    directory: appShellSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/'],
  },
  {
    name: 'i18n package',
    directory: i18nSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/app-shell/'],
  },
  {
    name: 'theme package',
    directory: themeSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/', 'packages/app-shell/'],
  },
  {
    name: 'admin app',
    directory: path.join(root, 'apps/admin/src'),
    forbiddenTargetPrefixes: [
      'apps/showcase/',
      'apps/shell/',
      'apps/project-a/',
      'apps/project-b/',
      'apps/starter/',
      'src/',
    ],
  },
  {
    name: 'showcase app',
    directory: path.join(root, 'apps/showcase/src'),
    forbiddenTargetPrefixes: [
      'apps/admin/',
      'apps/shell/',
      'apps/project-a/',
      'apps/project-b/',
      'apps/starter/',
      'src/',
    ],
  },
  {
    name: 'shell app',
    directory: path.join(root, 'apps/shell/src'),
    forbiddenTargetPrefixes: [
      'apps/admin/',
      'apps/showcase/',
      'apps/project-a/',
      'apps/project-b/',
      'apps/starter/',
      'src/',
    ],
  },
  {
    name: 'project-a app',
    directory: path.join(root, 'apps/project-a/src'),
    forbiddenTargetPrefixes: [
      'apps/admin/',
      'apps/showcase/',
      'apps/shell/',
      'apps/project-b/',
      'apps/starter/',
      'src/',
    ],
  },
  {
    name: 'project-b app',
    directory: path.join(root, 'apps/project-b/src'),
    forbiddenTargetPrefixes: [
      'apps/admin/',
      'apps/showcase/',
      'apps/shell/',
      'apps/project-a/',
      'apps/starter/',
      'src/',
    ],
  },
  {
    name: 'starter app',
    directory: starterSourceRoot,
    forbiddenTargetPrefixes: ['src/', 'apps/admin/', 'apps/admin-api/', 'server/', 'api/'],
  },
  {
    name: 'api app',
    directory: path.join(root, 'apps/admin-api/src'),
    forbiddenTargetPrefixes: [
      'src/',
      'apps/admin/',
      'apps/starter/',
      'apps/admin-api-vercel/',
      'packages/wui-react/',
    ],
  },
]
const importPattern =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g

function collectFiles(directory) {
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name)
    return entry.isDirectory() ? collectFiles(absolutePath) : [absolutePath]
  })
}

function resolveLocalImport(specifier, importerPath) {
  if (specifier.startsWith('.')) return path.resolve(path.dirname(importerPath), specifier)

  const matchingAlias = Object.entries(aliases)
    .sort(([left], [right]) => right.length - left.length)
    .find(([alias]) => specifier === alias || specifier.startsWith(`${alias}/`))

  if (!matchingAlias) return null

  const [alias, target] = matchingAlias
  const suffix = specifier === alias ? '' : specifier.slice(alias.length + 1)
  return path.resolve(root, target, suffix)
}

const violations = []

for (const rule of layerRules) {
  // Package stories are repository-only demonstrations and may use app fixtures/assets.
  // Runtime implementations (including their helpers) retain the strict source boundary.
  const layerFiles = collectFiles(rule.directory).filter(
    (filePath) =>
      sourceExtensions.has(path.extname(filePath)) &&
      !(rule.directory === packageSourceRoot && /\.stories\.[cm]?[jt]sx?$/.test(filePath))
  )
  for (const importerPath of layerFiles) {
    const source = fs.readFileSync(importerPath, 'utf8')
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1] || match[2]
      const targetPath = resolveLocalImport(specifier, importerPath)
      if (!targetPath) continue

      const relativeTarget = `${path.relative(root, targetPath).split(path.sep).join('/')}/`
      const forbiddenPrefix = rule.forbiddenTargetPrefixes.find((prefix) => relativeTarget.startsWith(prefix))
      if (forbiddenPrefix) {
        violations.push({ importerPath, specifier, forbiddenPrefix, layer: rule.name })
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`[import-boundaries] Found ${violations.length} forbidden layer import(s):`)
  for (const violation of violations) {
    console.error(
      `  - ${path.relative(root, violation.importerPath)} (${violation.layer}) imports "${violation.specifier}" (target ${violation.forbiddenPrefix} is outside this layer's contract)`
    )
  }
  process.exitCode = 1
} else {
  const checkedLayers = layerRules.map((rule) => rule.name).join(', ')
  console.log(`[import-boundaries] ${checkedLayers} source layers respect package and dependency boundaries.`)
}
