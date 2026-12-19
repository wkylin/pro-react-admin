import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { log } from 'node:console'
import { spawnSync } from 'node:child_process'
import { createPagesPlan, createPagesTaskEnv } from '../config/pages-plan.mjs'
import { renderPortalHtml } from './pages-portal.mjs'
import { workspaceRoot, resolveInside } from '../config/project-registry.mjs'
import { localCli } from './local-cli.mjs'

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const repository = process.env.GITHUB_REPOSITORY || 'wkylin/pro-react-admin'
const [owner, repo] = repository.split('/')
const plan = createPagesPlan({
  target: process.env.PAGES_TARGET || 'all',
  basePath: process.env.PAGES_BASE_PATH ?? (repo.endsWith('.github.io') ? '/' : `/${repo}/`),
  siteUrl: process.env.PAGES_SITE_URL || `https://${owner}.github.io`,
  buildTool: process.env.BUILD_TOOL,
})
if (process.argv.includes('--dry-run')) {
  log(JSON.stringify(plan, null, 2))
} else {
  const output = path.join(workspaceRoot, 'dist-combined')
  fs.rmSync(output, { recursive: true, force: true })
  fs.mkdirSync(output, { recursive: true })
  const run = (args, env) => {
    const result = spawnSync(process.execPath, args, { cwd: workspaceRoot, stdio: 'inherit', env })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error(`Pages build failed: ${args[0]} (exit ${result.status})`)
  }
  for (const task of plan.tasks) {
    const env = createPagesTaskEnv(task, process.env)
    if (task.kind === 'app') {
      run(['scripts/project-command.mjs', task.action, task.name], env)
    } else {
      run(
        [
          localCli('storybook', 'storybook'),
          'build',
          '-c',
          env.BUILD_TOOL === 'vite' ? 'apps/storybook/.storybook/vite' : 'apps/storybook/.storybook',
          '-o',
          'storybook-static',
          '--disable-telemetry',
        ],
        env
      )
      run(['scripts/add-storybook-base.cjs'], env)
    }
    const source = task.source
    if (!fs.existsSync(path.join(source, 'index.html'))) throw new Error(`Missing Pages artifact: ${source}`)
    const destination = task.destination ? resolveInside(output, task.destination, 'Pages output') : output
    fs.mkdirSync(destination, { recursive: true })
    // Copy immediately: ordinary projects and federation remotes share their registered build directory.
    fs.cpSync(source, destination, { recursive: true })
  }
  const links = [
    ...(plan.tasks.some((task) => task.name === 'showcase') ? [['默认应用', './#/signin']] : []),
    ...plan.tasks.filter((task) => task.name === 'admin').map(() => ['企业演示', './enterprise/#/signin']),
    ...plan.tasks
      .filter((task) => task.kind === 'app' && task.action === 'build' && task.destination.startsWith('projects/'))
      .map((task) => [task.name, `./${task.destination}/`]),
    ...(plan.tasks.some((task) => task.destination === 'mfe') ? [['微前端', './mfe/#/portal']] : []),
    ['Storybook', './storybook/'],
  ]
  const html = renderPortalHtml(version, links, repository)
  fs.writeFileSync(path.join(output, 'portal.html'), html)
  if (!fs.existsSync(path.join(output, 'index.html'))) fs.writeFileSync(path.join(output, 'index.html'), html)
  fs.writeFileSync(path.join(output, '.nojekyll'), '')
  const bundlers = [...new Set(plan.tasks.map((task) => task.bundler))]
  fs.writeFileSync(
    path.join(output, 'deployment.json'),
    JSON.stringify(
      {
        target: plan.target,
        bundler: bundlers.length === 1 ? bundlers[0] : 'mixed',
        base: plan.base,
        origin: plan.origin,
        entries: plan.tasks.map(({ name, action, destination, bundler }) => ({ name, action, destination, bundler })),
      },
      null,
      2
    )
  )
  log(`[pages] Built ${plan.target} at ${plan.origin}${plan.base} into dist-combined`)
}
