import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { completeChat, resolveAssistantConfig } = require('./chat.cjs')

test('DeepSeek key is accepted and a custom base still needs an explicit model', () => {
  assert.deepEqual(resolveAssistantConfig({ DEEPSEEK_API_KEY: ' ds-key ' }), {
    apiKey: 'ds-key',
    baseUrl: 'https://api.x.ai/v1',
    model: 'grok-4.7',
    configured: true,
  })
  assert.equal(
    resolveAssistantConfig({
      DEEPSEEK_API_KEY: 'ds-key',
      ASSISTANT_BASE_URL: 'https://api.deepseek.com',
    }).configured,
    false
  )
  assert.deepEqual(
    resolveAssistantConfig({
      ASSISTANT_API_KEY: 'assistant-key',
      DEEPSEEK_API_KEY: 'ds-key',
      ASSISTANT_BASE_URL: 'https://api.deepseek.com/',
      ASSISTANT_MODEL: 'deepseek-flash',
    }),
    {
      apiKey: 'assistant-key',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      configured: true,
    }
  )
})

test('DeepSeek requests disable thinking and omit the xAI reasoning field', async () => {
  const calls = []
  const result = await completeChat({
    request: {
      question: '本地怎么先跑起来？',
      history: [],
      projectId: 'admin',
      route: '/assistant',
      authMode: 'enterprise',
      locale: 'zh',
    },
    env: {
      ASSISTANT_API_KEY: 'ds-key',
      ASSISTANT_BASE_URL: 'https://api.deepseek.com',
      ASSISTANT_MODEL: 'deepseek-flash',
    },
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body), authorization: init.headers.Authorization })
      return Response.json({ choices: [{ message: { role: 'assistant', content: '分别启动 admin-api 与 admin。' } }] })
    },
  })
  assert.equal(result.answer, '分别启动 admin-api 与 admin。')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions')
  assert.equal(calls[0].authorization, 'Bearer ds-key')
  assert.equal(calls[0].body.model, 'deepseek-flash')
  assert.deepEqual(calls[0].body.thinking, { type: 'disabled' })
  assert.equal(calls[0].body.reasoning_effort, undefined)
})
