import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { loadConfigFromFile } from 'vite'
import { resolveProject, workspaceRoot } from '../config/project-registry.mjs'

const configFile = path.join(workspaceRoot, 'build/vite/app.config.ts')
const htmlRoot = path.dirname(configFile)

test('Vite HTML resolves registered entries in development and production', async () => {
  const previousProject = process.env.PROJECT
  try {
    for (const project of ['showcase', 'project-a']) {
      process.env.PROJECT = project
      const entry = resolveProject(project).entry
      for (const command of ['serve', 'build']) {
        const loaded = await loadConfigFromFile(
          { command, mode: command === 'serve' ? 'development' : 'production' },
          configFile,
          workspaceRoot
        )
        assert.ok(loaded, 'Vite config must load')
        const plugin = loaded.config.plugins.find((candidate) => candidate.name === 'application-html')
        assert.ok(plugin, 'HTML entry plugin must exist')
        const transformed = plugin.transformIndexHtml.handler('<script type="module" src="./src/index.tsx"></script>')
        const expected =
          command === 'serve'
            ? `/@fs/${entry.split(path.sep).join('/').replace(/^\/+/, '')}`
            : path.relative(htmlRoot, entry).split(path.sep).join('/')
        assert.ok(transformed.includes(`src="${expected}"`), `${project} ${command} must use ${expected}`)
        assert.equal(transformed.includes('../../src/index.tsx'), false)

        const scanEntry = path.relative(htmlRoot, entry).split(path.sep).join('/')
        assert.deepEqual(
          loaded.config.optimizeDeps?.entries,
          [scanEntry],
          `${project} ${command} must scan the real app entry relative to the Vite root`
        )
        assert.equal(fs.existsSync(path.resolve(htmlRoot, scanEntry)), true)
        assert.equal(
          loaded.config.optimizeDeps?.noDiscovery,
          true,
          `${project} ${command} must disable runtime dependency discovery`
        )
        const include = loaded.config.optimizeDeps?.include ?? []
        assert.ok(include.includes('react/jsx-dev-runtime'), `${project} ${command} must prebundle the JSX runtime`)
        assert.ok(include.includes('video.js'), `${project} ${command} must prebundle package-only video.js`)
        assert.ok(include.includes('shiki'), `${project} ${command} must prebundle package-only shiki`)
        if (project === 'showcase') {
          assert.ok(include.includes('react-markdown'), `${project} ${command} must prebundle lazy markdown deps`)
        }
        const scanCacheKey = createHash('sha256')
          .update(['noDiscovery', scanEntry, ...include].join('\n'))
          .digest('hex')
          .slice(0, 12)
        assert.ok(
          loaded.config.plugins.some((candidate) => candidate.name === `dependency-scan-entries:${scanCacheKey}`),
          `${project} ${command} must invalidate the prebundle cache when the scan entry or include list changes`
        )
        assert.ok(
          loaded.config.plugins.some((candidate) => candidate.name === 'optimize-deps-include-watch'),
          `${project} ${command} must restart when a source edit adds a new bare import`
        )
      }
    }
  } finally {
    if (previousProject === undefined) delete process.env.PROJECT
    else process.env.PROJECT = previousProject
  }
})
