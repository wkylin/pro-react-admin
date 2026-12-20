import path, { dirname } from 'path'
import fs from 'fs'
import { merge } from 'webpack-merge'
import CopyWebpackPlugin from 'copy-webpack-plugin'
import webpack from 'webpack'
import MiniCssExtractPlugin from 'mini-css-extract-plugin'
import CssMinimizerPlugin from 'css-minimizer-webpack-plugin'
import * as glob from 'glob'
import { PurgeCSSPlugin } from 'purgecss-webpack-plugin'
import CompressionWebpackPlugin from 'compression-webpack-plugin'
import { sentryWebpackPlugin } from '@sentry/webpack-plugin'
import { InjectManifest } from '@serwist/webpack-plugin'
import FileManagerPlugin from 'filemanager-webpack-plugin'
import HtmlMinimizerPlugin from 'html-minimizer-webpack-plugin'
import { EsbuildPlugin } from 'esbuild-loader'
import ImageMinimizerPlugin from 'image-minimizer-webpack-plugin'
import common from './webpack.common.js'
import paths from './paths.js'
import { clientEnvKeys } from '../client-env.js'
import { remoteProjects } from './mfe.config.js'
import { bundleBudget } from './bundle-budget.js'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const root = path.resolve(__dirname, '../..')

const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

// 第三方库正则匹配（用于代码分割）
const regVendor = /[\\/]node_modules[\\/](axios|classnames|lodash)[\\/]/

const useSentryMap = process.env.SENTRY_SOURCE_MAP === 'map'
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN
const buildTime = new Date().toISOString()

const mfeRole = (process.env.MFE_ROLE || '').toString().trim() // 'host' | 'remote' | ''
const isMfeEnabled = mfeRole === 'host' || mfeRole === 'remote'
const isRemoteContainer = (chunk) => mfeRole === 'remote' && chunk.name === paths.federationName
const applicationChunks = (chunk) => !isRemoteContainer(chunk)

const parseByteBudget = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

const maxEntrypointSize = parseByteBudget(
  process.env.WEBPACK_MAX_ENTRYPOINT_SIZE,
  bundleBudget.initialJavaScriptCssBytes
)
const maxAssetSize = parseByteBudget(process.env.WEBPACK_MAX_ASSET_SIZE, bundleBudget.singleJavaScriptCssAssetBytes)

const optimizedAudioDir = path.join(root, 'apps/showcase/src/assets-optimized/audio')
const optimizedVideoDir = path.join(root, 'apps/showcase/src/assets-optimized/video')
const hasOptimizedAudio = fs.existsSync(optimizedAudioDir)
const hasOptimizedVideo = fs.existsSync(optimizedVideoDir)

// Scan only workspace source files. Scanning apps/ and packages/ wholesale also
// loaded node_modules and media binaries, which exhausted Vercel's 8 GB build memory.
const purgeContentPatterns = [
  path.join(root, 'packages', '*', 'src', '**', '*.{js,jsx,mjs,cjs,ts,tsx,mdx,html,css,less,json}'),
  path.join(root, 'apps', '*', 'src', '**', '*.{js,jsx,mjs,cjs,ts,tsx,mdx,html,css,less,json}'),
  path.join(paths.appDir, '**', '*.{js,jsx,mjs,cjs,ts,tsx,mdx,html,css,less,json}'),
]
const purgeContentPaths = [
  ...new Set(
    glob.sync(purgeContentPatterns, {
      nodir: true,
      ignore: ['**/node_modules/**', '**/dist/**'],
    })
  ),
]

const prodWebpackConfig = merge(common, {
  mode: 'production',
  resolve:
    hasOptimizedAudio || hasOptimizedVideo
      ? {
          alias: {
            ...(hasOptimizedAudio ? { '@assets/audio': optimizedAudioDir } : {}),
            ...(hasOptimizedVideo ? { '@assets/video': optimizedVideoDir } : {}),
          },
        }
      : {},
  // Cache resolution and injected variables must not leak across project builds.
  cache: {
    type: 'filesystem',
    name: `${paths.projectName}-${mfeRole || 'standalone'}-${process.env.BUILD_GOAL || 'production'}`,
    version: JSON.stringify({
      aliases: common.resolve.alias,
      environment: Object.fromEntries(
        [...clientEnvKeys, ...remoteProjects.map(({ envKey }) => envKey), 'SENTRY_SOURCE_MAP', 'DEBUG_PROD'].map(
          (key) => [key, process.env[key]]
        )
      ),
    }),
    buildDependencies: { config: [__filename] },
  },
  infrastructureLogging: {
    level: 'error',
  },
  // 生产调试开关：设置环境变量 DEBUG_PROD=1 可在 production 构建中输出 source-map 并关闭压缩，便于定位仅在构建后出现的问题。
  // 默认保持原有生产行为（无 source-map，开启压缩）。
  devtool:
    process.env.DEBUG_PROD === '1' ? 'source-map' : useSentryMap && sentryAuthToken ? 'hidden-source-map' : false,
  plugins: [
    new webpack.ProvidePlugin({
      React: 'react',
    }),
    new MiniCssExtractPlugin({
      filename: 'static/css/[name].[contenthash].css',
      chunkFilename: 'static/css/[name].[contenthash].css',
      ignoreOrder: true,
    }),
    new PurgeCSSPlugin({
      paths: purgeContentPaths,
      only: ['bundle', 'vendor', 'dist'],
      safelist: {
        standard: [/^ant-/],
      },
    }),
    new CompressionWebpackPlugin({
      algorithm: 'gzip',
      test: /\.(js|css|html|svg)$/,
      threshold: 8192,
      minRatio: 0.8,
    }),
    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.join(root, 'public-optimized/audio'),
          to: path.resolve(paths.build, 'audio'),
          noErrorOnMissing: true,
        },
        ...(Array.isArray(paths.copyPublicDirs)
          ? paths.copyPublicDirs.map((fromDir) => ({
              from: fromDir,
              to: paths.build,
              noErrorOnMissing: true,
              globOptions: {
                ignore: ['**/index.html', '**/audio/**'],
              },
            }))
          : []),
      ],
    }),
    new webpack.DefinePlugin({
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
    }),
    new InjectManifest({
      swSrc: path.join(root, 'build/sw.ts'),
      swDest: 'sw.js',
      compileSrc: true,
      disablePrecacheManifest: false,
      maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      exclude: [
        /\.map$/,
        /^manifest.*\.js$/,
        /\.gz$/,
        /\.br$/,
        /asset-manifest\.json$/,
        /version\.json$/,
        /\.(mp3|mp4|wav|webm)$/i,
        /monaco\/.*\.worker\.js$/,
      ],
      include: [/\.(js|css|html|ico|png|svg|webp|json|txt|woff|woff2)$/i],
    }),
  ],
  optimization: {
    minimize: process.env.DEBUG_PROD !== '1',
    minimizer:
      process.env.DEBUG_PROD === '1'
        ? []
        : [
            new CssMinimizerPlugin({
              minify: CssMinimizerPlugin.cssnanoMinify,
            }),
            new EsbuildPlugin({
              target: 'es2018',
              // 保留对象展开操作符，避免生成有问题的辅助函数
              keepNames: true,
            }),
            new HtmlMinimizerPlugin({
              minify: HtmlMinimizerPlugin.htmlMinifierTerserMinify,
            }),
            // Temporarily disabled ImageMinimizerPlugin
            // new ImageMinimizerPlugin({
            //   loader: false,
            //   test: /\.(png|jpe?g|gif|webp|avif)$/i,
            //   minimizer: {
            //     implementation: ImageMinimizerPlugin.sharpMinify,
            //     options: {
            //       encodeOptions: {
            //         // Safe defaults; tune per your quality/size preference.
            //         jpeg: { quality: 78, mozjpeg: true },
            //         png: { compressionLevel: 9, palette: true },
            //         webp: { quality: 80 },
            //         avif: { quality: 50 },
            //       },
            //     },
            //   },
            // }),
          ],
    splitChunks: {
      // Hosts load remoteEntry.js by itself. Its eager shared providers must
      // stay in that entry so the container exists as soon as the script loads.
      chunks: applicationChunks,
      minChunks: 3,
      maxAsyncRequests: 6,
      maxInitialRequests: 4,
      automaticNameDelimiter: '~',
      cacheGroups: {
        vendor: {
          test: regVendor,
          name: 'vendor',
          minChunks: 1,
          priority: 10,
          enforce: true,
          chunks: applicationChunks,
        },
        react: {
          test(module) {
            return module.resource && module.resource.includes('node_modules/react')
          },
          chunks: (chunk) => chunk.canBeInitial() && applicationChunks(chunk),
          filename: 'react.[contenthash].js',
          priority: 1,
          maxInitialRequests: 2,
          minChunks: 1,
        },
        // 确保 zustand 及其 middleware 打包到同一个 chunk 中，避免多实例问题
        zustand: {
          test: /[\\/]node_modules[\\/](zustand|immer)[\\/]/,
          name: 'vendor-zustand',
          chunks: applicationChunks,
          priority: 20,
          enforce: true,
        },
        // 确保 hls.js 被完整打包，避免构建后 HLS 播放问题
        hls: {
          test: /[\\/]node_modules[\\/]hls\.js[\\/]/,
          name: 'vendor-hls',
          chunks: applicationChunks,
          priority: 20,
          enforce: true,
        },
        // commons: {
        //   name: 'commons',
        //   minChunks: 2,
        //   chunks: 'all',
        //   priority: 5,
        // },
      },
    },
    // IMPORTANT for Module Federation:
    // When MFE is enabled (host/remote builds), keep runtime in the entry bundles.
    // Otherwise remoteEntry.js becomes a pure chunk that depends on runtime.*.js,
    // and hosts will fail with ScriptExternalLoadError ("Loading script failed").
    runtimeChunk: isMfeEnabled ? false : { name: 'runtime' },
  },
  performance: {
    hints: 'warning',
    maxEntrypointSize,
    maxAssetSize,
  },
})

prodWebpackConfig.plugins.push({
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('EmitVersionManifestPlugin', (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: 'EmitVersionManifestPlugin',
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONS,
        },
        () => {
          compilation.emitAsset(
            'version.json',
            new webpack.sources.RawSource(
              JSON.stringify(
                {
                  version: packageJson.version,
                  buildTime,
                  project: paths.projectName || 'showcase',
                },
                null,
                2
              )
            )
          )
        }
      )
    })
  },
})

if (useSentryMap) {
  if (sentryAuthToken) {
    prodWebpackConfig.plugins.push(
      sentryWebpackPlugin({
        release: { name: process.env.SENTRY_RELEASE || `${packageJson.name}@${packageJson.version}` },
        sourcemaps: {
          assets: path.join(paths.build, '**/*.{js,mjs,js.map,mjs.map}'),
          filesToDeleteAfterUpload: path.join(paths.build, '**/*.map'),
        },
        authToken: sentryAuthToken,
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        url: process.env.SENTRY_URL,
        telemetry: false,
        errorHandler(error) {
          if (process.env.SENTRY_UPLOAD_SOFT_FAIL === '1') {
            console.warn(`[sentry] Source map upload failed; continuing build: ${error?.message || error}`)
            return
          }
          throw error
        },
      })
    )
  } else {
    throw new Error('SENTRY_SOURCE_MAP=map requires SENTRY_AUTH_TOKEN for the release upload')
  }
}

// 如果设置了 DIST_ZIP 环境变量，则在构建完成后把 dist 压缩到 dist-zip/pro-react-admin.zip
if (process.env.DIST_ZIP === '1' || process.env.DIST_ZIP === 'true') {
  prodWebpackConfig.plugins.push(
    new FileManagerPlugin({
      events: {
        onEnd: {
          mkdir: [path.join(root, 'dist-zip')],
          archive: [
            {
              source: paths.build,
              destination: path.join(
                root,
                'dist-zip',
                paths.projectName && paths.projectName !== 'showcase'
                  ? `pro-react-admin-${paths.projectName}.zip`
                  : 'pro-react-admin.zip'
              ),
            },
          ],
        },
      },
    })
  )
}

export default prodWebpackConfig
