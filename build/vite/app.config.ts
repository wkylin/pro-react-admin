import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { serwist } from '@serwist/vite'
import svgr from 'vite-plugin-svgr'
import compression from 'vite-plugin-compression'
import { visualizer } from 'rollup-plugin-visualizer'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import monacoEditorPlugin from 'vite-plugin-monaco-editor-esm'
import { createHash } from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ZipArchive } from 'archiver'
import packageJson from '../../package.json' with { type: 'json' }
import { loadProjectRegistry, resolveProject, resolveBuildOutput } from '../../config/project-registry.mjs'
import { createPathAliases } from '../aliases.js'
import { createPublicEnv } from '../public-env.js'
import { readWorkspaceEnv } from '../load-env.js'
import { createFederationPlugins } from '../module-federation.ts'
import { createDevProxy, createDevTrackingStatusPlugin } from '../dev-proxy.ts'
import { buildStats } from '../stats.ts'
import { injectBootSplashHtml } from '../boot-splash.mjs'
import { resolveDevPort } from './dev-port.mjs'
import {
  collectOptimizeDepsInclude,
  createOptimizeDepsIncludeWatchPlugin,
  listWorkspacePackageSourceRoots,
} from './optimize-deps.mjs'

const configDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(configDir, '../..')
const bootEnv: Record<string, string | undefined> = { ...readWorkspaceEnv('development', root), ...process.env }
const bootProject = resolveProject(bootEnv.PROJECT || bootEnv.VITE_PROJECT || 'showcase')
const bootRole = (bootEnv.MFE_ROLE || '').trim()
const preferredPort = Number(bootEnv.PORT || (bootProject.remote ? bootProject.remote.devPort : 8080))
const isViteServe = !process.argv.includes('build') && !process.argv.includes('preview')
let resolvedPort = preferredPort
if (isViteServe && bootRole !== 'remote') {
  const reserved =
    bootRole === 'host'
      ? loadProjectRegistry()
          .remotes.map((remote: { devPort: number }) => remote.devPort)
          .filter((devPort: number) => devPort !== preferredPort)
      : []
  resolvedPort = await resolveDevPort(preferredPort, {
    reserved,
    cached: process.env.PRA_RESOLVED_DEV_PORT,
  })
  if (resolvedPort !== preferredPort) {
    console.log(`Port ${preferredPort} is in use; using ${resolvedPort} instead.`)
  }
  process.env.PORT = String(resolvedPort)
  process.env.PRA_RESOLVED_DEV_PORT = String(resolvedPort)
}
const normalizeBase = (value = '/') => {
  const raw = value.trim()
  if (!raw || raw === '/') return '/'
  if (raw === '.' || raw === './') return './'
  if (/^https?:\/\//.test(raw)) return raw.endsWith('/') ? raw : `${raw}/`
  return `/${raw.replace(/^\/+|\/+$/g, '')}/`
}

export default defineConfig(({ mode, command }) => {
  const env: Record<string, string | undefined> = { ...readWorkspaceEnv(mode, root), ...process.env }
  const selected = resolveProject(env.PROJECT || env.VITE_PROJECT || 'showcase')
  const { name: project } = selected
  const base = normalizeBase(env.PUBLIC_URL || env.VITE_BASE)
  const outDir = resolveBuildOutput(selected, env.VITE_OUT_DIR, 'vite')
  const isBuild = command === 'build'
  const buildTime = new Date().toISOString()
  const role = (env.MFE_ROLE || '').trim()
  if (role && role !== 'host' && role !== 'remote') throw new Error('MFE_ROLE must be host or remote')
  const port = isBuild ? preferredPort : resolvedPort
  const clientEnv = createPublicEnv({ mode, project, source: { ...env, PUBLIC_URL: base, BUILD_TOOL: 'vite' } })
  const isDemoBuild = ['true', '1', 'yes', 'y', 'on'].includes((clientEnv.REACT_APP_USE_MOCK || '').toLowerCase())
  const useSentry = env.SENTRY_SOURCE_MAP === 'map'
  if (isBuild && useSentry && !env.SENTRY_AUTH_TOKEN) {
    throw new Error('SENTRY_SOURCE_MAP=map requires SENTRY_AUTH_TOKEN for the release upload')
  }
  const useAnalyze = env.USE_ANALYZE === '1' || env.USE_ANALYZE === 'true'
  const debug = env.DEBUG_PROD === '1'
  const projectPublicDir = path.join(selected.sourceRoot, 'public')
  const aliases = createPathAliases(root, { '@routers': selected.routers })
  if (selected.project.authentication === 'enterprise' && !isDemoBuild) {
    aliases['@pages/signin'] = path.join(root, 'packages/app-shell/src/auth/components/EnterpriseSignIn.tsx')
    aliases['@platform/auth/mocks/permission'] = path.join(
      root,
      'packages/auth/src/browser/mocks/permission.enterprise.ts'
    )
    // Keep the documented local demo account out of production bundles.
    if (isBuild) {
      aliases['@platform/auth/mocks/enterpriseDemo'] = path.join(
        root,
        'packages/auth/src/browser/mocks/enterpriseDemo.empty.ts'
      )
    }
  }
  if (selected.project.authentication === 'enterprise')
    aliases['@stateless/SoundBar'] = path.join(root, 'packages/app-shell/src/layouts/proHeader/NoSoundBar.tsx')
  for (const kind of ['audio', 'video']) {
    const optimized = path.join(root, 'apps/showcase/src/assets-optimized', kind)
    if (isBuild && fs.existsSync(optimized)) aliases[`@assets/${kind}`] = optimized
  }
  const copyTargets = []
  if (project !== 'showcase' && fs.existsSync(projectPublicDir)) {
    copyTargets.push({
      src: [
        `${projectPublicDir}/**/*`,
        `!${projectPublicDir}/**/.gitkeep`,
        `!${projectPublicDir}/**/index.html`,
        `!${projectPublicDir}/**/audio/**`,
      ],
      dest: '.',
      rename: { stripBase: path.relative(root, projectPublicDir).split(path.sep).length },
    })
  }
  const optimizedAudio = path.join(root, 'public-optimized/audio')
  if (isBuild && fs.existsSync(optimizedAudio)) copyTargets.push({ src: `${optimizedAudio}/*`, dest: 'audio' })

  const entryRelativeToViteRoot = path.relative(configDir, selected.entry).split(path.sep).join('/')
  const entryUrl = isBuild
    ? entryRelativeToViteRoot
    : `/@fs/${selected.entry.split(path.sep).join('/').replace(/^\/+/, '')}`
  // Scan from the real application entry. The HTML template has no module
  // script because transformIndexHtml injects it later, so the default HTML
  // glob cannot see lazy route dependencies. Keep the path relative to the
  // Vite root (build/vite), which is the cwd used by the dependency scanner.
  const dependencyScanEntries = [entryRelativeToViteRoot]
  // Runtime discovery is what produced "optimized dependencies changed.
  // reloading" on first visits to lazy routes. Collect every current-app and
  // workspace-package bare import up front, then turn discovery off so Vite
  // never full-reloads the page to pick up a dep it missed at startup.
  const optimizeDepsSourceRoots = [selected.sourceRoot, ...listWorkspacePackageSourceRoots(root)]
  const optimizeDepsAliases = Object.keys(aliases)
  const collectInclude = () =>
    collectOptimizeDepsInclude({
      workspaceRoot: root,
      sourceRoots: optimizeDepsSourceRoots,
      aliases: optimizeDepsAliases,
    })
  const optimizeDepsInclude = collectInclude()
  // Vite 8 hashes optimizeDeps.include/exclude, but not optimizeDeps.entries.
  // Keep a plugin name keyed by the scan entry and include list so an old
  // incomplete prebundle cache cannot be reused after this contract changes.
  const dependencyScanCacheKey = createHash('sha256')
    .update(['noDiscovery', ...dependencyScanEntries, ...optimizeDepsInclude].join('\n'))
    .digest('hex')
    .slice(0, 12)
  const dependencyScanCachePlugin: Plugin = {
    name: `dependency-scan-entries:${dependencyScanCacheKey}`,
  }
  const optimizeDepsIncludeWatchPlugin = createOptimizeDepsIncludeWatchPlugin({
    collectInclude,
    initialInclude: optimizeDepsInclude,
  })
  const applicationHtml: Plugin = {
    name: 'application-html',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const moduleScript = /<script\b[^>]*\btype=["']module["'][^>]*>\s*<\/script>/
        const injected = `<script type="module" src="${entryUrl}"></script>`
        const next = moduleScript.test(html)
          ? html.replace(moduleScript, injected)
          : html.includes('</body>')
            ? html.replace('</body>', `    ${injected}\n  </body>`)
            : `${html}${injected}`
        return injectBootSplashHtml(next, project)
      },
    },
  }
  const versionManifest: Plugin = {
    name: 'version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: packageJson.version, buildTime, project }, null, 2),
      })
    },
  }
  const zip: Plugin = {
    name: 'zip-after-build',
    apply: 'build',
    enforce: 'post',
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        if (env.ZIP_DIST !== '1' && env.ZIP_DIST !== 'true') return
        const directory = path.join(root, 'dist-zip')
        await fs.promises.mkdir(directory, { recursive: true })
        const output = fs.createWriteStream(
          path.join(directory, `pro-react-admin${project === 'showcase' ? '' : `-${project}`}.zip`)
        )
        const archive = new ZipArchive({ zlib: { level: 9 } })
        await new Promise<void>((resolve, reject) => {
          output.on('close', resolve)
          output.on('error', reject)
          archive.on('error', reject)
          archive.pipe(output)
          archive.directory(outDir, false)
          void archive.finalize().catch(reject)
        })
      },
    },
  }
  const removeServiceWorkerSourceMap: Plugin = {
    name: 'remove-service-worker-source-map',
    apply: 'build',
    enforce: 'post',
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        // Serwist builds the service worker after the Sentry upload hook.
        if (useSentry) await fs.promises.rm(path.join(outDir, 'sw.js.map'), { force: true })
      },
    },
  }

  return {
    root: configDir,
    plugins: [
      dependencyScanCachePlugin,
      optimizeDepsIncludeWatchPlugin,
      svgr({ include: '**/*.svg', svgrOptions: { icon: true, exportType: 'default' } }),
      react(),
      ...(isBuild ? [] : [createDevTrackingStatusPlugin(env)]),
      ...(project === 'showcase'
        ? [
            monacoEditorPlugin({
              // monaco-editor 0.58 exports block the plugin's extensionless worker specifiers.
              languageWorkers: [],
              customWorkers: (
                [
                  ['editorWorkerService', 'editor/editor.worker.js'],
                  ['typescript', 'language/typescript/ts.worker.js'],
                  ['json', 'language/json/json.worker.js'],
                  ['css', 'language/css/css.worker.js'],
                  ['html', 'language/html/html.worker.js'],
                ] as const
              ).map(([label, worker]) => ({
                label,
                entry: path.join(root, 'node_modules/monaco-editor/esm/vs', worker),
              })),
              customDistPath: (_root, outputDirectory) => path.join(outputDirectory, 'monacoeditorwork'),
            }),
          ]
        : []),
      applicationHtml,
      versionManifest,
      ...(copyTargets.length ? viteStaticCopy({ targets: copyTargets, silent: true }) : []),
      serwist({
        disable: !isBuild,
        swSrc: path.join(root, 'build/sw.ts'),
        swDest: 'sw.js',
        globDirectory: outDir,
        injectionPoint: 'self.__SW_MANIFEST',
        rollupFormat: 'iife',
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,json,txt,woff,woff2}'],
        globIgnores: ['**/*.map', '**/*.gz', '**/*.br', 'version.json', '.vite/**', 'monacoeditorwork/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      }),
      ...(useAnalyze
        ? [
            visualizer({
              filename: path.join(root, 'artifacts/build/vite', project, 'report.html'),
              gzipSize: true,
              brotliSize: true,
              open: false,
            }),
          ]
        : []),
      ...(env.VITE_BUILD_STATS ? [buildStats(path.resolve(root, env.VITE_BUILD_STATS), project)] : []),
      ...(isBuild
        ? [compression({ algorithm: 'gzip' }), compression({ algorithm: 'brotliCompress', ext: '.br' })]
        : []),
      ...(useSentry && env.SENTRY_AUTH_TOKEN
        ? [
            sentryVitePlugin({
              org: env.SENTRY_ORG,
              project: env.SENTRY_PROJECT,
              url: env.SENTRY_URL,
              authToken: env.SENTRY_AUTH_TOKEN,
              telemetry: false,
              errorHandler(error) {
                throw error
              },
              release: { name: env.SENTRY_RELEASE || `${packageJson.name}@${packageJson.version}` },
              sourcemaps: {
                assets: `${outDir}/**/*.{js,mjs,js.map,mjs.map}`,
                filesToDeleteAfterUpload: `${outDir}/**/*.map`,
              },
            }),
          ]
        : []),
      ...createFederationPlugins({ project, role: role as 'host' | 'remote' | '', isDev: !isBuild, env }),
      removeServiceWorkerSourceMap,
      zip,
    ],
    define: {
      'process.env': JSON.stringify(clientEnv),
      __APP_ENV__: JSON.stringify(clientEnv),
      __APP_VERSION__: JSON.stringify(packageJson.version),
      __APP_DEMO__: isDemoBuild,
      __APP_ENTERPRISE__: selected.project.authentication === 'enterprise',
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
    },
    envPrefix: 'VITE_',
    base,
    cacheDir: path.join(root, 'node_modules/.vite', `${project}-${role || 'standalone'}-${mode}`),
    optimizeDeps: {
      // The HTML template gets its module script from transformIndexHtml, which the
      // dependency scanner cannot see. Keep the real application entry, and
      // prebundle the collected include list with discovery disabled so lazy
      // routes cannot trigger a runtime optimize + full reload.
      entries: dependencyScanEntries,
      include: optimizeDepsInclude,
      noDiscovery: true,
    },
    publicDir: path.join(root, 'public'),
    resolve: {
      alias: [
        ...Object.entries(aliases),
        ['node:dns', path.join(root, 'apps/showcase/src/features/secureCommunication/browserDns.ts')],
      ]
        .sort(([left], [right]) => right.length - left.length)
        .map(([find, replacement]) => ({ find, replacement })),
      dedupe: ['react', 'react-dom', 'zustand', 'immer'],
    },
    css: {
      preprocessorOptions: { less: { javascriptEnabled: true } },
      modules: { localsConvention: 'camelCase' },
    },
    server: {
      host: true,
      port,
      strictPort: true,
      fs: { allow: [root] },
      ...(role ? { origin: `http://localhost:${port}`, cors: true } : {}),
      proxy: createDevProxy(env),
    },
    preview: { host: true, port: 5174 },
    build: {
      outDir,
      emptyOutDir: true,
      manifest: true,
      sourcemap: debug ? true : useSentry && env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
      ...(debug ? { minify: false } : {}),
      chunkSizeWarningLimit: 2000,
      target: 'es2022',
    },
  }
})
