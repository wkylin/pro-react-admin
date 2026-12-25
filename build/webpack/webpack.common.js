import path, { dirname } from 'path'
import { createRequire } from 'node:module'
import HtmlWebpackPlugin from 'html-webpack-plugin'
import { BundleAnalyzerPlugin } from 'webpack-bundle-analyzer'
import AntdDayjsWebpackPlugin from 'antd-dayjs-webpack-plugin'
import CaseSensitivePathsPlugin from 'case-sensitive-paths-webpack-plugin'
// import CircularDependencyPlugin from 'circular-dependency-plugin'
import NodePolyfillPlugin from 'node-polyfill-webpack-plugin'
import { createBuildProgress } from './progress.js'
import ForkTsCheckerWebpackPlugin from 'fork-ts-checker-webpack-plugin'
import ESLintWebpackPlugin from 'eslint-webpack-plugin'
import WebpackCodeInspectorPlugin from '@code-inspector/webpack'
import webpack from 'webpack'
import MonacoEditorWebpackPlugin from 'monaco-editor-webpack-plugin'
import paths from './paths.js'
import { createPathAliases } from '../aliases.js'
import { generateRemotesConfig } from './mfe.config.js'
import RemoteManifestPlugin from './remote-manifest-plugin.js'
import BootSplashHtmlPlugin from './boot-splash-plugin.js'
import { bundleBudget } from './bundle-budget.js'
import { clientEnvKeys } from '../client-env.js'
import { applyWorkspaceEnv } from '../load-env.js'
import { getMfeSharedDependencies } from '../../config/mfe-contract.mjs'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const root = path.resolve(__dirname, '../..')
const require = createRequire(import.meta.url)

const isDev = process.env.NODE_ENV === 'development'
const isAnalyze = Boolean(Number(process.env.USE_ANALYZE || 0))
const isStatsOnly = process.env.STATS_ONLY === '1'
const skipBuildChecks = process.env.SKIP_WEBPACK_CHECKS === '1'
const buildProgress = createBuildProgress()

const mfeRole = (process.env.MFE_ROLE || '').toString().trim() // 'host' | 'remote' | ''
const isMfeHost = mfeRole === 'host'
const isMfeRemote = mfeRole === 'remote'
const isMfeEnabled = isMfeHost || isMfeRemote

if (mfeRole && !isMfeEnabled) {
  throw new Error('[webpack] MFE_ROLE must be either "host" or "remote"')
}
if (isMfeHost && paths.projectName !== 'shell') {
  throw new Error('[webpack] MFE_ROLE=host requires PROJECT=shell')
}
if (isMfeRemote && !paths.project.mfeExpose) {
  throw new Error('[webpack] MFE_ROLE=remote requires a registered Remote project')
}

const toMfeName = (name) => {
  const raw = (name || '').toString().trim() || 'app'
  const safe = raw.replace(/[^a-zA-Z0-9_]/g, '_')
  return /^[0-9]/.test(safe) ? `app_${safe}` : safe
}

const packageJson = (() => {
  try {
    const pkg = fs.readFileSync(path.join(root, 'package.json'), 'utf8')
    return JSON.parse(pkg)
  } catch {
    return { dependencies: {} }
  }
})()

const deps = {
  ...(packageJson.dependencies || {}),
  ...(packageJson.peerDependencies || {}),
}
const mfeSharedDependencies = isMfeEnabled ? getMfeSharedDependencies(deps) : {}

applyWorkspaceEnv(process.env.BUILD_GOAL || (isDev ? 'development' : 'production'), root)

// GitHub Pages typically serves the site under "/<repo>/".
// When building in GitHub Actions and PUBLIC_URL isn't explicitly provided,
// infer it from GITHUB_REPOSITORY to avoid broken asset paths.
const inferredGhPagesPublicUrl = (() => {
  try {
    const repo = process.env.GITHUB_REPOSITORY
    if (!repo) return ''
    const parts = repo.split('/')
    const repoName = parts[1]
    return repoName ? `/${repoName}/` : ''
  } catch {
    return ''
  }
})()

const normalizePublicPath = (value) => {
  const raw = (value ?? '').toString().trim()
  if (!raw) return '/'
  if (raw === '.') return '/'
  if (raw === './') return './'
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.endsWith('/') ? raw : `${raw}/`
  }
  // Prefer absolute paths so chunks load correctly on deep-link routes.
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

const rawPublicUrl = process.env.PUBLIC_URL
const prodPublicPath = normalizePublicPath(
  rawPublicUrl ||
    (process.env.GITHUB_ACTIONS === 'true' || process.env.GITHUB_ACTIONS === '1' ? inferredGhPagesPublicUrl : '')
)

// Keep the browser-facing value consistent with Webpack's asset base path on GitHub Pages.
if (
  process.env.PUBLIC_URL === undefined &&
  (process.env.GITHUB_ACTIONS === 'true' || process.env.GITHUB_ACTIONS === '1') &&
  inferredGhPagesPublicUrl
) {
  process.env.PUBLIC_URL = inferredGhPagesPublicUrl
}

// Only values in this explicit browser allowlist are passed to DefinePlugin.
const clientEnv = Object.fromEntries(
  clientEnvKeys.filter((key) => process.env[key] !== undefined).map((key) => [key, process.env[key]])
)
clientEnv.BUILD_TOOL = 'webpack'
if (
  paths.projectName === 'showcase' &&
  process.env.NODE_ENV !== 'production' &&
  !process.env.VERCEL &&
  process.env.ENTERPRISE_LOCAL_DEMO === 'true'
)
  clientEnv.REACT_APP_ENTERPRISE_LOCAL_DEMO = 'true'
const isDemoBuild = ['true', '1', 'yes', 'y', 'on'].includes((clientEnv.REACT_APP_USE_MOCK || '').toLowerCase())

const config = {
  // Module Federation 的 remote script loader 可能生成 async/await。
  // 明确目标环境为现代浏览器（2026年 ES2022 已被所有主流浏览器完全支持）。
  target: ['web', 'es2022'],
  entry: {
    app: paths.entry,
  },
  ignoreWarnings: [
    ...(isMfeEnabled
      ? [
          {
            message:
              /The generated code contains 'async\/await' because this module is using "external script"\.[\s\S]*your target environment does not appear to support 'async\/await'\./,
          },
        ]
      : []),
    {
      message: /Parsing of .*@code-inspector[\\/]core.* for build dependencies failed/,
    },
  ],
  output: {
    path: paths.build,
    publicPath: isMfeEnabled ? 'auto' : isDev ? '/' : prodPublicPath,
    environment: {
      asyncFunction: true,
    },
    uniqueName: isMfeEnabled ? toMfeName(paths.federationName) : undefined,
    // Only the Federation container exports a global; the standalone app must
    // not overwrite that container when its entry executes.
    filename: isDev ? 'static/js/[name].js' : 'static/js/[name].[contenthash].js',
    chunkFilename: isDev ? 'static/js/[name].js' : 'static/js/[name].[contenthash].js',
    // library: '',
    // libraryTarget: 'umd',
    // chunkLoadingGlobal: '',
    clean: true,
    // contentBase: path.join(__dirname, "public"), // 配置额外的静态文件内容的访问路径
  },
  resolve: {
    extensions: ['.mjs', '.js', '.ts', '.tsx', '...'],
    alias: {
      ...(paths.project.authentication === 'enterprise' && !isDemoBuild
        ? {
            '@pages/signin$': path.resolve(root, 'packages/app-shell/src/auth/components/EnterpriseSignIn.tsx'),
            '@platform/auth/mocks/permission$': path.resolve(
              root,
              'packages/auth/src/browser/mocks/permission.enterprise.ts'
            ),
            // Keep the documented local demo account out of production bundles.
            ...(!isDev
              ? {
                  '@platform/auth/mocks/enterpriseDemo$': path.resolve(
                    root,
                    'packages/auth/src/browser/mocks/enterpriseDemo.empty.ts'
                  ),
                }
              : {}),
          }
        : {}),
      ...(paths.project.authentication === 'enterprise'
        ? { '@stateless/SoundBar$': path.resolve(root, 'packages/app-shell/src/layouts/proHeader/NoSoundBar.tsx') }
        : {}),
      ...createPathAliases(root, {
        '@routers': paths.routersDir,
      }),
      // 确保关键依赖只有一个实例，避免 zustand middleware 错误
      zustand: path.resolve('./node_modules/zustand'),
      immer: path.resolve('./node_modules/immer'),
      react: path.resolve('./node_modules/react'),
      'react-dom': path.resolve('./node_modules/react-dom'),
    },
    symlinks: true,
  },
  plugins: [
    // @xmpp/resolve includes Node DNS discovery; the browser tool only accepts explicit ws(s) URLs.
    new webpack.NormalModuleReplacementPlugin(
      /^node:dns$/,
      path.join(root, 'apps/showcase/src/features/secureCommunication/browserDns.ts')
    ),
    new webpack.DefinePlugin({
      'process.env': JSON.stringify(clientEnv),
      __APP_ENV__: JSON.stringify(clientEnv),
      __APP_VERSION__: JSON.stringify(packageJson.version || '0.0.0'),
      __APP_DEMO__: isDemoBuild,
      __APP_ENTERPRISE__: paths.project.authentication === 'enterprise',
    }),
    ...(paths.projectName === 'showcase'
      ? [
          new MonacoEditorWebpackPlugin({
            languages: ['typescript', 'javascript', 'json', 'css', 'html', 'markdown'],
            filename: 'monaco/[name].worker.js',
          }),
        ]
      : []),
    new WebpackCodeInspectorPlugin({
      bundler: 'webpack',
      output: dirname(require.resolve('@code-inspector/webpack')),
    }),
    new HtmlWebpackPlugin({
      title:
        (isDev ? 'Pro React Dev' : 'Pro React Admin') +
        (paths.projectName && paths.projectName !== 'showcase' ? ` (${paths.projectName})` : ''),
      template: paths.htmlTemplate,
      favicon: paths.favicon,
      filename: 'index.html',
      inject: 'body',
      hash: true,
      cache: false,
      minify: isDev
        ? false
        : {
            removeAttributeQuotes: true,
            collapseWhitespace: true,
            removeComments: true,
            collapseBooleanAttributes: true,
            collapseInlineTagWhitespace: true,
            removeRedundantAttributes: true,
            removeScriptTypeAttributes: true,
            removeStyleLinkTypeAttributes: true,
            minifyCSS: true,
            minifyJS: true,
            minifyURLs: true,
            useShortDoctype: true,
          },
    }),
    new BootSplashHtmlPlugin(paths.projectName),
    new AntdDayjsWebpackPlugin(),
    new CaseSensitivePathsPlugin(),
    // new CircularDependencyPlugin({
    //   exclude: /node_modules/,
    //   include: /src/,
    //   failOnError: true,
    //   allowAsyncCycles: false,
    //   cwd: process.cwd(),
    // }),
    new NodePolyfillPlugin(),
    buildProgress.plugin,
    ...(skipBuildChecks
      ? []
      : [
          new ForkTsCheckerWebpackPlugin({
            async: true,
            typescript: {
              memoryLimit: (() => {
                const raw = process.env.TSC_MEMORY_LIMIT
                const parsed = Number(raw)
                return Number.isFinite(parsed) && parsed > 0 ? parsed : 4096
              })(),
            },
          }),
          new ESLintWebpackPlugin({
            context: root,
            files: [
              path.relative(root, paths.appDir) + '/**/*.{js,jsx,ts,tsx}',
              'packages/app-shell/src/**/*.{js,jsx,ts,tsx}',
              'packages/theme/src/**/*.{js,jsx,ts,tsx}',
              'packages/i18n/src/**/*.{js,jsx,ts,tsx}',
            ],
            exclude: 'node_modules', // 默认值
            cache: false, // 禁用/开启缓存
            cacheLocation: path.join(root, 'node_modules/.cache/.eslintcache'), // 缓存目录
          }),
        ]),
    ...(isMfeRemote
      ? [
          new RemoteManifestPlugin({
            projectName: paths.federationName,
            version: packageJson.version,
            sharedDependencies: mfeSharedDependencies,
          }),
        ]
      : []),
  ],
  module: {
    // Monaco 0.58 constructs workers with `new Worker(new URL(...))`, while
    // MonacoEditorWebpackPlugin already emits the configured worker files and
    // MonacoEnvironment.getWorkerUrl serves them. Skip webpack's duplicate workers
    // (notably a second ~6.9 MiB TypeScript worker chunk).
    parser: { javascript: { worker: false } },
    // 将缺失的导出提示成错误而不是警告
    strictExportPresence: true,
    rules: [
      {
        test: /\.m?js$/,
        resolve: {
          fullySpecified: false,
        },
      },
      {
        test: /\.md$/i,
        resourceQuery: /raw/,
        type: 'asset/source',
      },
      {
        test: /\.module\.css$/,
        use: [
          'style-loader',
          {
            loader: 'css-loader',
            options: {
              sourceMap: true,
              modules: {
                mode: 'local',
                auto: true,
                exportGlobals: true,
                localIdentName: isDev ? '[path][name]__[local]--[hash:base64:5]' : '[local]--[hash:base64:5]',
                localIdentContext: paths.src,
                namedExport: false,
                exportLocalsConvention: 'camelCase',
              },
              importLoaders: 1,
            },
          },
          'postcss-loader',
        ],
      },
      {
        test: /\.css$/,
        exclude: /\.module\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
      {
        test: /\.less$/i,
        use: [
          'style-loader',
          {
            loader: 'css-loader',
            options: {
              sourceMap: true,
              modules: {
                mode: 'local',
                auto: true,
                exportGlobals: true,
                localIdentName: isDev ? '[path][name]__[local]--[hash:base64:5]' : '[local]--[hash:base64:5]',
                localIdentContext: paths.src,
                namedExport: false,
                exportLocalsConvention: 'camelCase',
              },
              importLoaders: 3,
            },
          },
          {
            loader: 'postcss-loader',
            options: {
              postcssOptions: {
                ident: 'postcss',
                config: false,
                plugins: [
                  'postcss-flexbugs-fixes',
                  [
                    'postcss-preset-env',
                    {
                      autoprefixer: {
                        flexbox: 'no-2009',
                      },
                      stage: 3,
                    },
                  ],
                  'postcss-normalize',
                ],
              },
              sourceMap: true,
            },
          },
          {
            loader: 'less-loader',
            options: {
              sourceMap: true,
              lessOptions: {
                javascriptEnabled: true,
              },
            },
          },
        ],
      },
      {
        test: /\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'esbuild-loader',
            options: {
              // loader: 'tsx',
              target: 'es2022',
            },
          },
          {
            loader: 'babel-loader',
            options: {
              presets: [['@babel/preset-env', { modules: false }]],
              plugins: ['@babel/plugin-transform-object-rest-spread', '@babel/plugin-transform-runtime'],
            },
          },
        ],
      },
      {
        test: /\.(png|jpe?g|gif|webp|avif|eot|ttf|woff|woff2|mp4|mp3|mkv|pdf)$/i,
        type: 'asset',
        parser: {
          // Conditions for converting to base64
          dataUrlCondition: {
            maxSize: 25 * 1024, // 25kb
          },
        },
        generator: {
          filename: 'images/[contenthash][ext][query]',
        },
      },
      {
        test: /\.svg(\?v=\d+\.\d+\.\d+)?$/,
        use: [
          {
            loader: 'babel-loader',
            options: {
              presets: [['@babel/preset-env', { modules: false }], '@babel/preset-react'],
              plugins: ['@babel/plugin-transform-object-rest-spread', '@babel/plugin-transform-runtime'],
            },
          },
          {
            loader: '@svgr/webpack',
            options: {
              babel: false,
              icon: true,
            },
          },
        ],
      },
    ],
  },
  infrastructureLogging: buildProgress.infrastructureLogging,
  stats: {
    ...(isStatsOnly
      ? {
          all: false,
          assets: true,
          cachedAssets: true,
          groupAssetsByEmitStatus: false,
          groupAssetsByPath: false,
          groupAssetsByExtension: false,
          groupAssetsByChunk: false,
          groupAssetsByInfo: false,
          assetsSpace: Infinity,
          entrypoints: true,
          errors: true,
          warnings: true,
          errorDetails: true,
        }
      : isAnalyze
        ? {
            preset: 'verbose',
            assets: true,
            chunks: true,
            chunkModules: true,
            chunkOrigins: true,
            chunkRelations: true,
            entrypoints: true,
            modules: true,
            nestedModules: true,
            dependentModules: true,
            reasons: true,
            ids: true,
            errorDetails: true,
          }
        : {
            all: false,
            errors: true,
            warnings: true,
            errorDetails: true,
            moduleTrace: true,
            excludeAssets: /node_modules/,
          }),
  },
  // 性能提示
  performance: {
    hints: isDev ? false : 'warning',
    maxEntrypointSize: bundleBudget.initialJavaScriptCssBytes,
    maxAssetSize: bundleBudget.singleJavaScriptCssAssetBytes,
  },
}

if (isMfeEnabled) {
  const ModuleFederationPlugin = webpack.container.ModuleFederationPlugin
  const mfeName = toMfeName(paths.federationName)

  // 使用动态配置生成 remotes
  // 注意：即使当前构建目标是 remote，也可能会编译到 Host 的路由/页面文件。
  // 为避免出现 "Can't resolve 'projectA/App'" 这类编译错误，这里统一注册 remotes。
  const remotes = generateRemotesConfig(isDev, mfeSharedDependencies)

  // 输出配置信息（仅在开发环境）
  if (isDev && isMfeHost) {
    // eslint-disable-next-line no-console
    console.log('[MFE] Remote projects configured:', Object.keys(remotes).join(', '))
  }

  const resolveExpose = () => {
    if (!isMfeRemote) return {}
    const candidate = paths.mfeExpose
    if (!fs.existsSync(candidate)) {
      // eslint-disable-next-line no-console
      console.warn(`[mfe] Missing expose file: ${candidate}`)
    }
    return { './App': candidate }
  }

  config.plugins.push(
    new ModuleFederationPlugin({
      name: mfeName,
      filename: 'remoteEntry.js',
      // Use a string-keyed global to avoid minifier mangling the container name
      // (e.g. `var projectA` -> `var A`), which breaks host loading.
      library: { type: 'window', name: mfeName },
      exposes: resolveExpose(),
      remotes,
      shared: Object.fromEntries(
        Object.entries(mfeSharedDependencies).map(([name, requiredVersion]) => [
          name,
          { singleton: true, eager: true, strictVersion: true, requiredVersion },
        ])
      ),
    })
  )
}

if (isAnalyze) {
  const reportDir = path.join(root, 'artifacts/build/webpack', paths.projectName || 'showcase')
  fs.mkdirSync(reportDir, { recursive: true })
  config.plugins.push(
    new BundleAnalyzerPlugin({
      analyzerMode: 'static',
      reportFilename: path.join(reportDir, 'report.html'),
      openAnalyzer: false,
    })
  )
}

export default config
