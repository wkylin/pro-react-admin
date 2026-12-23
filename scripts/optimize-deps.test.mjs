import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { resolveProject, workspaceRoot } from '../config/project-registry.mjs'
import {
  collectOptimizeDepsInclude,
  listWorkspacePackageSourceRoots,
  OPTIMIZE_DEPS_ALWAYS_INCLUDE,
} from '../build/vite/optimize-deps.mjs'

const collectFor = (project) => {
  const selected = resolveProject(project)
  return collectOptimizeDepsInclude({
    workspaceRoot,
    sourceRoots: [selected.sourceRoot, ...listWorkspacePackageSourceRoots(workspaceRoot)],
    aliases: [],
  })
}

test('optimizeDeps include covers JSX runtimes and lazy or package-only libraries', () => {
  const include = collectFor('showcase')
  for (const specifier of [
    ...OPTIMIZE_DEPS_ALWAYS_INCLUDE,
    'react-markdown',
    'remark-gfm',
    'mermaid',
    'react-to-print',
    '@uiw/react-md-editor',
    'monaco-editor',
    'video.js',
    'shiki',
    'antd/locale/zh_CN',
    'zustand/middleware/immer',
  ]) {
    assert.equal(include.includes(specifier), true, `include must contain ${specifier}`)
  }
})

test('optimizeDeps include skips type-only and workspace alias specifiers', () => {
  const include = collectFor('showcase')
  for (const specifier of [
    'antd/es/table',
    'antd/es/tree',
    'antd/es/message/interface',
    'echarts/types/src/coord/geo/geoTypes.js',
    '@wui/AnimatedIcon',
    '@pro-react-admin/business-ui',
  ]) {
    assert.equal(include.includes(specifier), false, `include must skip ${specifier}`)
  }
  assert.equal(
    include.every((specifier) => !specifier.startsWith('.') && !path.isAbsolute(specifier)),
    true
  )
})
