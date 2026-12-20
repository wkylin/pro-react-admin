import path from 'path'
import webpack from 'webpack'
import { merge } from 'webpack-merge'
import ReactRefreshWebpackPlugin from '@pmmmwh/react-refresh-webpack-plugin'
import portfinder from 'portfinder'
import common from './webpack.common.js'
import devProxy from './dev.proxy.js'
import { createTrackingStatusMiddleware } from '../dev-tracking-status.js'
import paths from './paths.js'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const mfeRole = (process.env.MFE_ROLE || '').toString().trim() // 'host' | 'remote' | ''
const isMfeEnabled = mfeRole === 'host' || mfeRole === 'remote'

const devWebpackConfig = merge(common, {
  mode: 'development',
  devtool: 'eval-cheap-module-source-map',
  cache: { type: 'memory' },
  devServer: {
    host: process.env.HOST || '0.0.0.0',
    allowedHosts: 'all',
    historyApiFallback: true,
    ...(mfeRole === 'remote'
      ? {
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
          },
        }
      : {}),
    client: {
      logging: 'info',
      progress: true,
      overlay: {
        errors: true,
        warnings: false,
        runtimeErrors: false,
      },
    },
    static: (paths.devServerStatic || []).map((directory) => ({ directory })),
    compress: true,
    setupMiddlewares(middlewares) {
      // Keep API mistakes from being disguised as a successful SPA index.html response.
      const historyFallbackIndex = middlewares.findIndex(({ name }) => name === 'connect-history-api-fallback')
      const optionsMiddlewareIndex = middlewares.findIndex(({ name }) => name === 'options-middleware')
      const insertionIndex =
        historyFallbackIndex >= 0
          ? historyFallbackIndex
          : optionsMiddlewareIndex >= 0
            ? optionsMiddlewareIndex
            : middlewares.length

      middlewares.splice(insertionIndex, 0, {
        name: 'dev-tracking-status',
        middleware: createTrackingStatusMiddleware(process.env),
      })

      middlewares.splice(insertionIndex, 0, {
        name: 'tracking-api-unmatched',
        middleware: (request, response, next) => {
          const pathname = request.url?.split('?')[0] || ''
          if (pathname !== '/api/tracking' && !pathname.startsWith('/api/tracking/')) {
            next()
            return
          }

          response.statusCode = 503
          response.setHeader('Cache-Control', 'no-store')
          response.setHeader('Content-Type', 'application/json; charset=utf-8')
          response.end(
            JSON.stringify({
              error: 'tracking_api_unavailable',
              message: '埋点 API 路由未接通。请分别启动前端应用和 pnpm --filter @pro-react-admin/admin-api dev。',
            })
          )
        },
      })

      return middlewares
    },
    // open: true,
    hot: true,
    proxy: devProxy,
  },
  // watch: true,
  // watchOptions: {
  //   aggregateTimeout: 500,
  //   poll: 1000,
  //   ignored: /node_modules/,
  // },
  module: {
    rules: [
      {
        test: /\.(js|ts|jsx|tsx)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'babel-loader',
            options: {
              presets: [['@babel/preset-env', { modules: false }]],
              plugins: ['react-refresh/babel'].filter(Boolean),
            },
          },
        ],
      },
    ],
  },
  plugins: [
    new ReactRefreshWebpackPlugin({
      overlay: false,
    }),
    {
      apply(compiler) {
        compiler.hooks.infrastructureLog.tap('IgnoreClosedDevResponse', (origin, type, args) => {
          const error = args[1]
          // A browser can close a streamed asset request while navigating away.
          if (
            origin === 'webpack-dev-middleware' &&
            type === 'error' &&
            args[0] === 'Stream error:' &&
            error?.code === 'ERR_STREAM_PREMATURE_CLOSE' &&
            error.stack?.includes('ServerResponse.onclose')
          ) {
            return true
          }
        })
      },
    },
    // new webpack.debug.ProfilingPlugin({
    //   outputPath: path.join(__dirname, 'profiling/profileEvents.json'),
    // }),
  ],
  optimization: {
    removeAvailableModules: false,
    removeEmptyChunks: false,
    splitChunks: isMfeEnabled
      ? false
      : {
          chunks: 'async',
          cacheGroups: {
            vendor: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              chunks: 'all',
              priority: 10,
            },
          },
        },
    runtimeChunk: isMfeEnabled ? false : undefined,
    minimize: false,
    concatenateModules: false,
    usedExports: false,
  },
})

export default new Promise((resolve, reject) => {
  const basePort = (() => {
    const raw = process.env.PORT
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 8080
  })()

  portfinder.getPort(
    {
      port: basePort, // 默认8080端口；支持用 PORT 指定起始端口（适用于 MF 固定端口联调）
      stopPort: 65535, // maximum port
    },
    (err, port) => {
      if (err) {
        reject(err)
        return
      }
      devWebpackConfig.devServer.port = port
      resolve(devWebpackConfig)
    }
  )
})
