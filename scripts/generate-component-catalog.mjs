import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { error, log } from 'node:console'
import { fileURLToPath } from 'node:url'
import { format } from 'prettier'
import { libraryGroups } from '../config/library-contract.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const wuiSource = path.join(root, 'packages/wui-react/src')
const showcaseSrc = path.join(root, 'apps/showcase/src')
const appShellSourceRoot = path.join(root, 'packages/app-shell/src')
const componentRoot = path.join(showcaseSrc, 'components')
const indexFilePattern = /^index\.(?:[cm]?[jt]sx?)$/
const sourceFilePattern = /\.(?:[cm]?[jt]sx?)$/
const styleFilePattern = /\.(?:less|css|scss)$/

// Editor/OS metadata is local noise; ignore it so counts match a clean checkout.
const junkFilePattern = /^(?:\.DS_Store|Thumbs\.db|desktop\.ini)$/i
const collectFiles = (directory) => {
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) return collectFiles(absolutePath)
    return junkFilePattern.test(entry.name) ? [] : [absolutePath]
  })
}

const relative = (filePath) => path.relative(root, filePath).split(path.sep).join('/')
// Local builds write ignored output into src; keep the catalog identical to a clean checkout.
const generatedMediaRoot = path.join(root, 'apps/showcase/src/assets-optimized') + path.sep
const generatedAuthModule = path.join(root, 'packages/auth/src/accessDecision.js')
const catalogRoots = [
  appShellSourceRoot,
  path.join(root, 'packages/theme/src'),
  path.join(root, 'packages/i18n/src'),
  path.join(root, 'packages/business-ui/src'),
  path.join(root, 'packages/auth/src'),
  path.join(root, 'packages/data/src'),
  path.join(root, 'packages/platform/src'),
  path.join(root, 'packages/contracts/src'),
  path.join(root, 'apps/admin/src'),
  showcaseSrc,
  path.join(root, 'apps/shell/src'),
  path.join(root, 'apps/project-a/src'),
  path.join(root, 'apps/project-b/src'),
]
const srcFiles = catalogRoots.flatMap((directory) => collectFiles(directory)).filter(
  (filePath) => !filePath.startsWith(generatedMediaRoot) && filePath !== generatedAuthModule
)
const wuiSourceFiles = collectFiles(wuiSource)
const indexFiles = (directory) =>
  collectFiles(directory).filter((filePath) => indexFilePattern.test(path.basename(filePath)))
const entryDirectories = (directory) =>
  [...new Set(indexFiles(directory).map((filePath) => path.dirname(filePath)))].sort()
const directEntryDirectories = (directory) =>
  entryDirectories(directory).filter((entry) => path.dirname(entry) === directory)
const directFolders = (directory) =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

const appShellComponentsRoot = path.join(appShellSourceRoot, 'components')
const showcaseComponentEntries = fs.existsSync(componentRoot) ? directEntryDirectories(componentRoot) : []
const appShellComponentEntries = fs.existsSync(appShellComponentsRoot)
  ? directEntryDirectories(appShellComponentsRoot)
  : []
const statelessEntries = [...showcaseComponentEntries, ...appShellComponentEntries]
const statelessDirectEntries = statelessEntries
const statefulRoot = path.join(componentRoot, 'stateful')
const statefulEntries = fs.existsSync(statefulRoot) ? directEntryDirectories(statefulRoot) : []
const hooksRoot = path.join(showcaseSrc, 'hooks')
const appShellHooksRoot = path.join(appShellSourceRoot, 'hooks')
const hookEntries = [
  ...(fs.existsSync(hooksRoot)
    ? directEntryDirectories(hooksRoot).filter((entry) => path.basename(entry) !== 'hooks')
    : []),
  ...(fs.existsSync(appShellHooksRoot) ? directEntryDirectories(appShellHooksRoot) : []),
]
const standaloneFolders = fs.existsSync(componentRoot) ? directFolders(componentRoot) : []
const authComponentsRoot = path.join(root, 'packages/app-shell/src/auth/components')
const authFiles = (fs.existsSync(authComponentsRoot) ? collectFiles(authComponentsRoot) : [])
  .filter((filePath) => /\.(?:tsx|jsx)$/.test(filePath) && !/\.(?:test|spec)\.(?:tsx|jsx)$/.test(filePath))
  .map((filePath) => path.basename(filePath, path.extname(filePath)))
  .sort()
const pageEntries = entryDirectories(path.join(showcaseSrc, 'pages'))
const directPageEntries = directEntryDirectories(path.join(showcaseSrc, 'pages'))
const featureEntries = [
  ...directEntryDirectories(path.join(showcaseSrc, 'features')),
  ...directEntryDirectories(path.join(root, 'apps/admin/src/features')),
]
const projectEntries = [
  ...entryDirectories(path.join(root, 'apps/shell/src')),
  ...entryDirectories(path.join(root, 'apps/project-a/src')),
  ...entryDirectories(path.join(root, 'apps/project-b/src')),
  ...entryDirectories(path.join(root, 'apps/admin/src')),
]
const sharedUiEntries = []
const businessUiSource = path.join(root, 'packages/business-ui/src')
const businessUiEntries = directEntryDirectories(businessUiSource)
const wuiComponentEntries = directEntryDirectories(wuiSource)
const layoutRoot = path.join(root, 'packages/app-shell/src/layouts')
const layoutEntries = directEntryDirectories(layoutRoot)
const layoutRootHasEntry = fs.existsSync(path.join(layoutRoot, 'index.tsx'))
const styleFiles = srcFiles.filter((filePath) => styleFilePattern.test(filePath))
const cssModuleFiles = styleFiles.filter((filePath) => /\.module\.(?:less|css|scss)$/.test(filePath))
const appShellSourceFiles = fs.existsSync(appShellSourceRoot) ? collectFiles(appShellSourceRoot) : []
const storyFiles = [...srcFiles, ...wuiSourceFiles].filter((filePath) => /\.stories\.[cm]?[jt]sx?$/.test(filePath))
const sourceTestFiles = [...srcFiles, ...wuiSourceFiles].filter((filePath) =>
  /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(filePath)
)
const sourceFiles = srcFiles.filter((filePath) => sourceFilePattern.test(filePath))
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const workspaceFile = fs.readFileSync(path.join(root, 'pnpm-workspace.yaml'), 'utf8')
const workspacePackages = workspaceFile.match(/^packages:\s*\n((?:\s+-[^\n]*\n?)+)/m)?.[1]
const workspacePackageCount = workspacePackages ? workspacePackages.trim().split(/\r?\n/).length : 0
const formatNames = (names) => {
  if (names.length === 0) return '无'
  const columns = 4
  const rows = []
  for (let index = 0; index < names.length; index += columns) {
    const cells = names.slice(index, index + columns).map((name) => `\`${name}\``)
    while (cells.length < columns) cells.push('')
    rows.push(`| ${cells.join(' | ')} |`)
  }
  return [`| 模块 | 模块 | 模块 | 模块 |`, `| --- | --- | --- | --- |`, ...rows].join('\n')
}

const statelessNames = statelessEntries.map((entry) => path.relative(root, entry).split(path.sep).join('/'))
const statefulNames = statefulEntries.map((entry) => path.basename(entry))
const hookNames = hookEntries.map((entry) => path.basename(entry))
const sharedUiNames = sharedUiEntries.map((entry) => path.basename(entry))
const wuiComponentNames = wuiComponentEntries.map((entry) => path.basename(entry))
const layoutNames = [
  ...(layoutRootHasEntry ? ['ApplicationShell'] : []),
  ...layoutEntries.map((entry) => path.basename(entry)),
]

const markdown = `# 组件与源码清单

> 本文由 \`pnpm run generate:component-catalog\` 生成。统计按目录与入口文件计算，不等同于 AST 识别出的 React 函数组件数量；新增、移动或删除模块后重新生成。

## 工程规模

| 指标 | 数量 | 统计口径 |
| --- | ---: | --- |
| 应用与公共包源码文件 | ${srcFiles.length} | 包含源码、样式、资源与配置文件 |
| TS/JS 源文件 | ${sourceFiles.length} | \`.ts/.tsx/.js/.jsx\` 等源码扩展名 |
| \`packages/wui-react/src\` 文件 | ${wuiSourceFiles.length} | 组件库源码、stories 与组件文档 |
| 组件库 TS/JS 源文件 | ${wuiSourceFiles.filter((filePath) => sourceFilePattern.test(filePath)).length} | 组件库自身源码，不含 MDX |
| 样式文件 | ${styleFiles.length} | Less、CSS、SCSS |
| CSS Modules | ${cssModuleFiles.length} | 文件名含 \`.module.\` |
| Storybook stories | ${storyFiles.length} | \`*.stories.*\` |
| TS/JS 测试文件 | ${sourceTestFiles.length} | 应用源码与组件库 package 下的 \`*.test.*\`/\`*.spec.*\`；不含仓库级 E2E |
| 根 package scripts | ${Object.keys(packageJson.scripts || {}).length} | \`package.json#scripts\` 命令数 |
| pnpm workspace 项目 | ${workspacePackageCount} | \`pnpm-workspace.yaml\` 中的工作区条目 |

## 可复用模块分类

| 当前目录 | 数量 | 说明 |
| --- | ---: | --- |
| \`apps/showcase/src/components\` 与 \`packages/app-shell/src/components\` | ${statelessEntries.length} | 含 \`index.*\` 的模块目录 |
| \`apps/showcase/src/components/stateful\` | ${statefulEntries.length} | 含 \`index.*\` 的直接子目录 |
| \`apps/showcase/src/components\` 独立目录 | ${standaloneFolders.length} | 未归入现有分类目录的直接子目录 |
| \`packages/app-shell/src/auth/components\` TSX 文件 | ${authFiles.length} | 认证、鉴权和权限守卫相关模块 |
| \`apps/showcase/src/hooks\` 与 \`packages/app-shell/src/hooks\` | ${hookEntries.length} | 含入口文件的直接 Hook 模块目录，不含聚合入口 |
| 已删除的 \`src/shared/ui\` | ${sharedUiEntries.length} | 跨应用控件见 \`packages/business-ui\` |
| \`packages/business-ui/src\` | ${businessUiEntries.length} | 跨应用后台页面控件 |
| \`packages/wui-react/src\` | ${wuiComponentEntries.length} | 已进入独立源码边界的组件库模块 |
| \`packages/app-shell/src/layouts\` | ${layoutNames.length} | 应用壳与直接布局组件入口 |
| \`apps/showcase/src/pages\` 页面入口 | ${pageEntries.length} | 含 \`index.*\` 的页面模块目录（直接子目录 ${directPageEntries.length}） |
| 业务域 | ${featureEntries.length} | 已建立 feature-first 入口的业务域（含 showcase 与 admin） |
| 项目入口 | ${projectEntries.length} | 含 \`index.*\` 的项目模块目录 |

## 应用与壳组件入口

以下清单按当前目录统计 showcase 与 app-shell 组件。

${formatNames(statelessNames)}

## Stateful 目录入口

${formatNames(statefulNames)}

## Hook 模块

${formatNames(hookNames)}

## Shared UI 模块

${formatNames(sharedUiNames)}

## WUI 组件库模块

${formatNames(wuiComponentNames)}

## WUI 分组导出

七个分组提供下列当前组件库实现；根组件及子路径由组件库契约维护。分组不从根入口再导出，安装可选 peers 见 [npm 使用说明](../../NPM_README.md)。

${libraryGroups
  .map(
    (group) => `### ${group.subpath}

入口：\`@w.ui/wui-react/${group.subpath}\`

${formatNames(group.runtimeExports)}`
  )
  .join('\n\n')}

## Layout 模块

${formatNames(layoutNames)}

## Showcase 组件目录

${formatNames(standaloneFolders)}

## 鉴权与权限组件文件

${formatNames(authFiles)}
`

const outputPath = path.join(root, 'docs', 'components', 'COMPONENT_CATALOG.md')
const formattedMarkdown = await format(markdown, { filepath: outputPath })
if (process.argv.includes('--check')) {
  const current = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, 'utf8') : ''
  if (current !== formattedMarkdown) {
    error(`[component-catalog] ${relative(outputPath)} is stale. Run: pnpm run generate:component-catalog`)
    process.exitCode = 1
  } else {
    log(`[component-catalog] ${relative(outputPath)} is up to date.`)
  }
} else {
  fs.writeFileSync(outputPath, formattedMarkdown)
  log(
    `[component-catalog] Generated ${relative(outputPath)} (${statelessEntries.length} stateless entries, ${sharedUiEntries.length} shared UI entries, ${hookEntries.length} hook modules).`
  )
}
