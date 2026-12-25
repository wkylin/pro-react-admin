import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { loadAssistantKnowledge } = require('./knowledge.cjs')
const { retrieveFoundation } = require('./retrieve.cjs')

const QUESTIONS = {
  'choose-entry': '我要做租户后台，该启动哪个应用？',
  'tech-stack': '这个项目用 Vite 还是 Webpack？',
  'architecture-map': '新业务应该放在哪个目录？',
  'quick-start': '本地怎么先跑起来？',
  'start-projects': '微前端要开几个终端？',
  'multi-build': 'serve:dist 为什么看不到接口？',
  'pluggable-config': '怎样从 Mock 切到真实登录？',
  'scaffold-project': '生成项目后先改哪些文件？',
  deploy: '为什么只发布页面还不能真实登录？',
  'quality-checks': '加了一个页面后要跑哪些检查？',
  boundaries: '现在能不能接 OIDC？',
  'further-reading': '销售模块该看哪份文档？',
}

test('each foundation section is retrieved by its acceptance question', () => {
  const knowledge = loadAssistantKnowledge()
  for (const [sectionId, question] of Object.entries(QUESTIONS)) {
    const result = retrieveFoundation(question, knowledge)
    assert.ok(
      result.sections.some((section) => section.id === sectionId),
      `${sectionId} missed for ${question}: ${result.sections.map((section) => section.id).join(',')}`
    )
  }
})

test('OIDC questions always include the boundaries section', () => {
  const knowledge = loadAssistantKnowledge()
  const result = retrieveFoundation('现在能不能接 OIDC？', knowledge)
  assert.equal(result.sections.some((section) => section.id === 'boundaries'), true)
})

test('handbook questions retrieve the section that contains the asked fact', () => {
  const knowledge = loadAssistantKnowledge()
  const startup = retrieveFoundation('如何启动企业后台', knowledge)
  assert.equal(startup.sections.some((section) => section.id === 'quick-start'), true)
  const storybook = retrieveFoundation('Storybook Vite 开发端口是多少？', knowledge)
  assert.equal(storybook.sections.some((section) => section.id === 'start-projects'), true)
  const showcase = retrieveFoundation('只启动 showcase 能不能问技术底座助手？', knowledge, { authMode: 'mock' })
  assert.equal(
    showcase.sections.some((section) => ['start-projects', 'quick-start', 'pluggable-config'].includes(section.id)),
    true
  )
})
