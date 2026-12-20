import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const statsPath = path.resolve(root, process.argv[2] || 'artifacts/build/webpack/showcase/stats.json')
const budgets = JSON.parse(fs.readFileSync(path.join(root, 'config/bundle-budget.json'), 'utf8'))
const projectName = process.argv[3] || process.env.PROJECT || 'showcase'
const budget = { ...budgets, ...budgets.projects?.[projectName] }

if (!fs.existsSync(statsPath)) {
  throw new Error(
    `Missing Webpack stats file: ${path.relative(root, statsPath)}. Run BUILD_TOOL=webpack pnpm --filter @pro-react-admin/showcase build -- --stats first.`
  )
}

const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'))
if (stats.errors?.length) {
  throw new Error(`Webpack reported ${stats.errors.length} build error(s); inspect ${path.relative(root, statsPath)}.`)
}

const assetMap = new Map((stats.assets || []).map((asset) => [asset.name, asset]))
const entrypoint = stats.entrypoints?.app || Object.values(stats.entrypoints || {})[0]
const entrypointAssets = (entrypoint?.assets || [])
  .map((asset) => (typeof asset === 'string' ? asset : asset.name))
  .filter((name) => typeof name === 'string' && /\.(?:js|css)$/i.test(name) && !/\.map$/i.test(name))

if (!entrypointAssets.length) {
  throw new Error('Webpack stats do not contain initial JavaScript/CSS assets for the app entrypoint.')
}

const assetSize = (name) => {
  const record = assetMap.get(name)
  if (record && Number.isFinite(record.size)) return record.size
  const matchingEntrypoint = (entrypoint?.assets || []).find((asset) => asset?.name === name)
  return Number(matchingEntrypoint?.size || 0)
}

const initialSize = entrypointAssets.reduce((total, name) => total + assetSize(name), 0)
const assetAllowances = (budget.assetAllowances || [])
  .filter((allowance) => allowance && typeof allowance.pattern === 'string' && Number.isFinite(allowance.maxBytes))
  .map((allowance) => ({ ...allowance, regex: new RegExp(allowance.pattern) }))
const assetLimit = (name) => {
  const allowance = assetAllowances.find(({ regex }) => regex.test(name))
  return allowance
    ? Math.max(allowance.maxBytes, budget.singleJavaScriptCssAssetBytes)
    : budget.singleJavaScriptCssAssetBytes
}
const oversized = [...assetMap.values()]
  .filter(({ name }) => /\.(?:js|css)$/i.test(name))
  .map(({ name, size }) => ({ name, size, limit: assetLimit(name) }))
  .filter(({ size, limit }) => size > limit)

console.log(
  `[bundle-budget] initial JS/CSS: ${(initialSize / 1024 / 1024).toFixed(2)} MiB / ${(budget.initialJavaScriptCssBytes / 1024 / 1024).toFixed(2)} MiB`
)
for (const { name, size } of entrypointAssets.map((name) => ({ name, size: assetSize(name) }))) {
  console.log(`  ${(size / 1024).toFixed(1)} KiB  ${name}`)
}

const totalSize = [...assetMap.values()]
  .filter(({ name }) => /\.(?:js|css)$/i.test(name))
  .reduce((total, asset) => total + asset.size, 0)
if (budget.totalJavaScriptCssBytes)
  console.log(
    `[bundle-budget] all JS/CSS: ${(totalSize / 1024 / 1024).toFixed(2)} MiB / ${(budget.totalJavaScriptCssBytes / 1024 / 1024).toFixed(2)} MiB`
  )
if (
  initialSize > budget.initialJavaScriptCssBytes ||
  oversized.length ||
  (budget.totalJavaScriptCssBytes && totalSize > budget.totalJavaScriptCssBytes)
) {
  process.exitCode = 1
  for (const { name, size, limit } of oversized) {
    console.error(
      `[bundle-budget] oversized asset: ${name} (${(size / 1024 / 1024).toFixed(2)} MiB > ${(limit / 1024 / 1024).toFixed(2)} MiB)`
    )
  }
  console.error('[bundle-budget] exceeded; update the budget only after reviewing a new baseline.')
}
