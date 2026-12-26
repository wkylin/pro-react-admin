import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const project = process.argv[2]
const budgets = JSON.parse(fs.readFileSync(path.join(root, 'config/vite-bundle-budget.json'), 'utf8'))
const limit = budgets.projects?.[project]?.initialGzipBytes
if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error(`No Vite bundle budget for project: ${project}`)

const statsPath = path.resolve(root, process.argv[3] || `artifacts/build/vite/${project}/stats.json`)
if (!fs.existsSync(statsPath)) throw new Error(`Missing Vite stats: ${statsPath}. Build ${project} with --stats first.`)
const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'))
if (stats.project !== project) throw new Error(`Vite stats project does not match ${project}.`)
if (!Array.isArray(stats.assets) || !Array.isArray(stats.initialAssets)) throw new Error('Invalid Vite stats.')
const assets = new Map(stats.assets.map((asset) => [asset.name, asset]))
if (assets.size !== stats.assets.length) throw new Error('Duplicate assets in Vite stats.')
const initial = [...new Set(stats.initialAssets)].filter(
  (name) => typeof name === 'string' && /\.(?:js|css)$/i.test(name)
)
if (!initial.length) throw new Error('Vite stats contain no initial JavaScript/CSS assets.')
let total = 0
for (const name of initial) {
  const size = assets.get(name)?.gzipSize
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error(`Missing gzip size for initial asset: ${name}`)
  total += size
}
console.log(
  `[vite-bundle-budget] ${project} initial JS/CSS gzip: ${(total / 1024).toFixed(1)} KiB / ${(limit / 1024).toFixed(1)} KiB (${initial.length} assets)`
)
if (total > limit) {
  console.error('[vite-bundle-budget] exceeded; review the build before changing the budget.')
  process.exitCode = 1
}
