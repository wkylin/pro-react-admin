// lhkit 配置（lighthouse-kit）。字段说明：https://github.com/wkylin/lighthouse-kit#配置
/** @type {import('lighthouse-kit').UserConfig} */
export default {
  // 构建命令。想把问题对到源码，可让构建输出 source map（Vite：加 --sourcemap hidden），并在下面 sourceMap 里指向构建目录。
  build: {
    command:
      'node ./node_modules/webpack/bin/webpack.js --config ./build/webpack/webpack.prod.js --devtool hidden-source-map --stats errors-warnings',
    env: {
      PROJECT: 'default',
      MFE_ROLE: '',
      BUILD_GOAL: 'production',
      NODE_ENV: 'production',
      // 本地静态服务挂在根路径，避免旧的部署前缀导致脚本请求回退为 HTML。
      PUBLIC_URL: '/',
      // source map 仅用于本地审计，不触发 Sentry 上传。
      SENTRY_SOURCE_MAP: 'no',
      DIST_ZIP: '0',
      USE_ANALYZE: '0',
    },
  },
  // 三选一：项目自己的服务命令；工具托管构建目录；或只写网址扫描外部服务（不构建、不起服务）。
  serve: { static: 'dist' },
  // serve: { command: 'pnpm run preview', url: 'http://localhost:4173', readyPath: '/' },
  // serve: { url: 'https://staging.example.com' },
  // https: { enabled: true, port: 4443 },          // HTTP/2 + 自签证书的前置代理，贴近线上
  pages: ['/'],
  // beforePage: async ({ page, url, warmup }) => {},  // 打开每页前的准备（写 sessionStorage、登录态等）
  runs: 3, // 每页次数，取中位数
  // visit: 'repeat',                                // 'first' 首次访问（默认）；'repeat' 回访
  sourceMap: { maps: 'dist' },
  docs: { audiences: ['dev', 'lead'] },
  ai: { enabled: false, sourceRoot: 'src' }, // API 分析：可加 provider: 'openai' / 'deepseek'；Key 从对应环境变量读取
  // ai: { enabled: true, provider: 'deepseek', maxFindings: 10, concurrency: 2 },
  // 在助手当前会话中分析：保持 API 关闭，使用 lighthouse-kit skill 或 lhkit ai-export / ai-import。
}
