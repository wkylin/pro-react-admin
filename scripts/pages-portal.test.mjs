import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPortalLinks, renderPortalHtml } from './pages-portal.mjs'

const allTasks = [
  { kind: 'app', name: 'showcase', action: 'build', destination: '' },
  { kind: 'app', name: 'admin', action: 'build', destination: 'enterprise' },
  { kind: 'app', name: 'project-a', action: 'build', destination: 'projects/projectA' },
  { kind: 'app', name: 'project-b', action: 'build', destination: 'projects/projectB' },
  { kind: 'app', name: 'shell', action: 'mfe-build', destination: 'mfe' },
  { kind: 'storybook', name: 'storybook', destination: 'storybook' },
]

test('builds Pages links with overview and the live enterprise entry for the upstream repository', () => {
  assert.deepEqual(buildPortalLinks(allTasks, 'wkylin/pro-react-admin'), [
    ['默认应用', './#/signin'],
    ['项目概览', './#/overview'],
    ['企业演示', './enterprise/#/signin'],
    ['企业入口', 'https://pro-react-admin-enterprise.vercel.app/#/signin'],
    ['project-a', './projects/projectA/'],
    ['project-b', './projects/projectB/'],
    ['微前端', './mfe/#/portal'],
    ['Storybook', './storybook/'],
  ])
})

test('omits entries that were not built and keeps forks free of the upstream Vercel link', () => {
  const links = buildPortalLinks(
    [
      { kind: 'app', name: 'admin', action: 'build', destination: 'enterprise' },
      { kind: 'storybook', name: 'storybook', destination: 'storybook' },
    ],
    'someone/fork'
  )
  assert.deepEqual(links, [
    ['企业演示', './enterprise/#/signin'],
    ['Storybook', './storybook/'],
  ])
})

test('renders the current version and entry metadata without stale labels', () => {
  const html = renderPortalHtml('7.0.3', buildPortalLinks(allTasks), 'wkylin/pro-react-admin')
  assert.match(html, /ENGINEERING PLATFORM · 7\.0\.3/)
  assert.doesNotMatch(html, /ENGINEERING PLATFORM · 5\.1/)
  assert.match(html, /<span class="entry-card__title">Project A<\/span>/)
  assert.match(html, /独立业务项目/)
  assert.match(html, /<span class="entry-card__title">企业入口<\/span>/)
  assert.match(html, /https:\/\/pro-react-admin-enterprise\.vercel\.app\/#\/signin/)
  assert.match(html, /docs\/FOUNDATION\.md/)
  assert.match(html, /docs\/deployment\/VERCEL_NEON_ENTERPRISE\.md/)
})

test('escapes rendered values and keeps fallback entries usable', () => {
  const html = renderPortalHtml('<7.0.3>', [['未知<入口>', 'https://example.test/?a="b"']], 'owner/repo')
  assert.match(html, /&lt;7\.0\.3&gt;/)
  assert.match(html, /未知&lt;入口&gt;/)
  assert.match(html, /href="https:\/\/example\.test\/\?a=&quot;b&quot;"/)
  assert.match(html, /https:\/\/github\.com\/owner\/repo/)
})
