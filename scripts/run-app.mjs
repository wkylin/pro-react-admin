import path from 'node:path'
import process from 'node:process'
import { createBuildPlan } from '../config/project-registry.mjs'
import { localCli, runNodeCli } from './local-cli.mjs'

const action = process.argv[2]
const options = process.argv.slice(3)
if (!['dev', 'build'].includes(action)) {
  throw new Error('Usage: run-app.mjs <dev|build> [--stats] [--standalone]')
}

const project = path.basename(process.cwd())
const bundler = process.env.BUILD_TOOL || 'vite'
const standalone = options.includes('--standalone')
if (standalone && (action !== 'build' || project === 'shell' || project === 'admin' || project === 'showcase')) {
  throw new Error('--standalone requires a remote build')
}
const mfe =
  standalone || project === 'shell' || process.env.MFE_ROLE === 'remote' || process.env.MFE_ROLE === 'host'
const planAction = mfe ? (action === 'dev' ? 'mfe-dev' : standalone ? 'mfe-build-standalone' : 'mfe-build') : action
const inherited = {
  ...process.env,
  BUILD_TOOL: bundler,
  PROJECT: project,
}
if (project === 'admin' && inherited.REACT_APP_USE_MOCK === undefined) inherited.REACT_APP_USE_MOCK = 'false'

const plan = createBuildPlan(planAction, project, inherited)
if (options.includes('--stats')) {
  if (action !== 'build') throw new Error('--stats requires a build action')
  Object.assign(plan.env, { USE_ANALYZE: '1', SENTRY_SOURCE_MAP: 'no' })
  if (plan.bundler === 'vite') plan.env.VITE_BUILD_STATS = `artifacts/build/vite/${plan.selected.name}/stats.json`
  else {
    plan.env.STATS_ONLY = '1'
    plan.args.push(`--json=artifacts/build/webpack/${plan.selected.name}/stats.json`)
  }
}

runNodeCli(plan.bundler === 'vite' ? localCli('vite') : localCli('webpack-cli', 'webpack-cli'), plan.args, plan.env)
