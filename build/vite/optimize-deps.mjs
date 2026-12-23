import fs from 'node:fs'
import { builtinModules, createRequire } from 'node:module'
import path from 'node:path'

const SOURCE_FILE_RE = /\.[cm]?[jt]sx?$/
const SKIP_FILE_RE = /\.(?:test|spec|stories)\.[cm]?[jt]sx?$/
const ASSET_RE = /\.(?:css|less|scss|sass|svg|png|jpe?g|webp|gif|ico|json|wasm|woff2?|ttf|eot|mp[34]|webm)(?:\?|$)/i
const IMPORT_RE =
  /(?:from\s+|import\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)?|import\s+|export\s+\*\s+from\s+|export\s+\{[^}]*\}\s+from\s+)['"]([^'"]+)['"]/g
const TYPE_ONLY_IMPORT_RE =
  /\b(?:import|export)\s+type\s+(?:\*\s+as\s+\w+|\{[\s\S]*?\}|\*\s*|[\w$]+)?(?:\s+from\s+)?['"][^'"]+['"]\s*;?/g

/** JSX runtimes are injected by the compiler, so a source scan never sees them. */
export const OPTIMIZE_DEPS_ALWAYS_INCLUDE = [
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
]

const SKIP_DIR_NAMES = new Set(['node_modules', 'dist', 'coverage', '.git'])
const NODE_BUILTINS = new Set([...builtinModules, ...builtinModules.map((name) => name.replace(/^node:/, ''))])

const isAliasSpecifier = (specifier, aliases) =>
  aliases.some((alias) => specifier === alias || specifier.startsWith(`${alias}/`))

const packageNameOf = (specifier) => {
  if (specifier.startsWith('@')) {
    const [scope, name] = specifier.split('/')
    return name ? `${scope}/${name}` : specifier
  }
  return specifier.split('/')[0]
}

const resolveRuntime = (require, specifier) => {
  try {
    return require.resolve(specifier)
  } catch {
    try {
      return require.resolve(packageNameOf(specifier))
    } catch {
      return null
    }
  }
}

const isTypeOnlyResolution = (resolved) =>
  resolved.endsWith('.d.ts') || resolved.includes(`${path.sep}types${path.sep}`) || /\/types\//.test(resolved)

const walkSourceFiles = (directory, files) => {
  if (!fs.existsSync(directory)) return
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (SKIP_DIR_NAMES.has(entry.name)) continue
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      walkSourceFiles(fullPath, files)
      continue
    }
    if (!SOURCE_FILE_RE.test(entry.name) || SKIP_FILE_RE.test(entry.name)) continue
    files.push(fullPath)
  }
}

/**
 * @param {string} workspaceRoot
 * @returns {string[]}
 */
export const listWorkspacePackageSourceRoots = (workspaceRoot) => {
  const packagesDir = path.join(workspaceRoot, 'packages')
  if (!fs.existsSync(packagesDir)) return []
  return fs
    .readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(packagesDir, entry.name, 'src'))
    .filter((sourceRoot) => fs.existsSync(sourceRoot))
}

/**
 * Collect every runtime bare import reachable from the current app and workspace packages.
 * Vite skips its own crawl when optimizeDeps.noDiscovery is true, so this list is
 * the complete prebundle set and must include nested package sources such as
 * video.js and shiki even if the current app has not imported those wrappers yet.
 */
/**
 * @param {{ workspaceRoot: string, sourceRoots: string[], aliases?: string[] }} options
 * @returns {string[]}
 */
export const collectOptimizeDepsInclude = ({ workspaceRoot, sourceRoots, aliases = [] }) => {
  const require = createRequire(path.join(workspaceRoot, 'package.json'))
  const files = []
  for (const sourceRoot of sourceRoots) walkSourceFiles(sourceRoot, files)

  const found = new Set(OPTIMIZE_DEPS_ALWAYS_INCLUDE)
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8').replace(TYPE_ONLY_IMPORT_RE, '')
    IMPORT_RE.lastIndex = 0
    let match
    while ((match = IMPORT_RE.exec(text))) {
      const specifier = match[1]
      const packageName = packageNameOf(specifier)
      if (
        specifier.startsWith('.') ||
        specifier.startsWith('/') ||
        specifier.startsWith('node:') ||
        specifier.startsWith('virtual:') ||
        specifier.includes('virtual:') ||
        specifier.includes('/types/') ||
        NODE_BUILTINS.has(specifier) ||
        NODE_BUILTINS.has(packageName) ||
        isAliasSpecifier(specifier, aliases) ||
        specifier.startsWith('@pro-react-admin/') ||
        specifier.startsWith('@w.ui/') ||
        ASSET_RE.test(specifier)
      ) {
        continue
      }
      const resolved = resolveRuntime(require, specifier)
      if (!resolved || isTypeOnlyResolution(resolved)) continue
      found.add(specifier)
    }
  }

  return [...found].sort()
}

/**
 * optimizeDeps is computed when Vite loads its config. If a later source edit
 * introduces a new bare import, restart so the include list is rebuilt before
 * the browser asks for that module. Runtime discovery stays off, so this never
 * turns into the mid-navigation "optimized dependencies changed" full reload.
 */
/**
 * @param {{ collectInclude: () => string[], initialInclude: string[] }} options
 */
export const createOptimizeDepsIncludeWatchPlugin = ({ collectInclude, initialInclude }) => {
  let current = initialInclude.join('\n')
  let timer
  return {
    name: 'optimize-deps-include-watch',
    apply: 'serve',
    configureServer(server) {
      const check = () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          const nextInclude = collectInclude()
          const next = nextInclude.join('\n')
          if (next === current) return
          current = next
          server.config.logger.info(
            'optimizeDeps.include changed after a source import update; restarting to prebundle the new set',
            { timestamp: true }
          )
          void server.restart()
        }, 200)
      }
      server.watcher.on('add', check)
      server.watcher.on('change', check)
      server.watcher.on('unlink', check)
    },
  }
}
