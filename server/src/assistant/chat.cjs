'use strict'

const { loadAssistantKnowledge } = require('./knowledge.cjs')
const { retrieveFoundation } = require('./retrieve.cjs')
const { TOOLS, runAssistantTool } = require('./tools.cjs')

const DEFAULT_BASE_URL = 'https://api.x.ai/v1'
const DEFAULT_MODEL = 'grok-4.7'
const DEEPSEEK_HOST = 'api.deepseek.com'

class AssistantError extends Error {
  constructor(code, status) {
    super(code)
    this.name = 'AssistantError'
    this.code = code
    this.status = status
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDeepSeekBase(baseUrl) {
  try {
    return new URL(baseUrl).hostname === DEEPSEEK_HOST
  } catch {
    return false
  }
}

function resolveAssistantConfig(env = process.env) {
  const apiKey = String(env.ASSISTANT_API_KEY || env.DEEPSEEK_API_KEY || env.XAI_API_KEY || '').trim()
  const baseUrl = String(env.ASSISTANT_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '')
  const customBase = Boolean(env.ASSISTANT_BASE_URL && env.ASSISTANT_BASE_URL.replace(/\/+$/, '') !== DEFAULT_BASE_URL)
  const model = String(env.ASSISTANT_MODEL || (customBase ? '' : DEFAULT_MODEL)).trim()
  return { apiKey, baseUrl, model, configured: Boolean(apiKey && model) }
}

function normalizeChatRequest(body) {
  if (!isRecord(body)) throw new AssistantError('invalid_assistant_request', 400)
  if (body.model !== undefined || body.system !== undefined || body.path !== undefined)
    throw new AssistantError('invalid_assistant_request', 400)
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (!question || Array.from(question).length > 1000) throw new AssistantError('invalid_question', 400)
  const history = body.history === undefined ? [] : body.history
  if (!Array.isArray(history) || history.length > 16) throw new AssistantError('invalid_history', 400)
  const normalizedHistory = history.map((item) => {
    if (!isRecord(item) || (item.role !== 'user' && item.role !== 'assistant') || typeof item.content !== 'string')
      throw new AssistantError('invalid_history', 400)
    const content = item.content.trim()
    if (!content || Array.from(content).length > 1000) throw new AssistantError('invalid_history', 400)
    return { role: item.role, content }
  })
  if (typeof body.projectId !== 'string' || !body.projectId.trim()) throw new AssistantError('invalid_project', 400)
  if (typeof body.route !== 'string' || body.route.includes('#')) throw new AssistantError('invalid_route', 400)
  if (body.authMode !== 'enterprise' && body.authMode !== 'mock') throw new AssistantError('invalid_auth_mode', 400)
  if (body.locale !== 'zh' && body.locale !== 'en') throw new AssistantError('invalid_locale', 400)
  return {
    question,
    history: normalizedHistory,
    projectId: body.projectId.trim(),
    route: body.route,
    authMode: body.authMode,
    locale: body.locale,
  }
}

function citationsOf(sections) {
  return sections.map((section) => ({ sectionId: section.id, title: section.title }))
}

function commandsOf(sections) {
  return [...new Set(sections.flatMap((section) => section.commands ?? []))].slice(0, 8)
}

function readingOf(sections) {
  return [...new Set(sections.flatMap((section) => section.docs ?? []))].slice(0, 6)
}

function buildMessages(request, retrieval, knowledge) {
  const locale = request.locale === 'en' ? 'English' : 'Chinese'
  const knowledgeText = retrieval.sections
    .map(
      (section) =>
        `[${section.id}] ${section.title}\n${section.summary}\ncommands: ${(section.commands ?? []).join(' | ')}\npaths: ${(section.paths ?? []).join(' | ')}`
    )
    .join('\n\n')
  const uncovered = retrieval.covered
    ? ''
    : '\nThe handbook does not cover this question. Say so and point to further-reading.'
  return [
    {
      role: 'system',
      content: [
        'You are the Pro React Admin foundation assistant.',
        'Answer only from the retrieved handbook sections and tool results.',
        'Give the conclusion first, then commands or file paths.',
        'Cite section ids for key claims.',
        'If the handbook says a capability is not implemented, say it is not available.',
        'Do not invent scripts, ports, output directories or permission codes.',
        'Do not reveal secrets, session tokens or local absolute secrets.',
        'Do not explain how to bypass login, permissions or tenant isolation.',
        `Reply in ${locale}.`,
        `Current project=${request.projectId} route=${request.route} authMode=${request.authMode}.`,
        knowledge.boundaries.facts.join(' '),
        uncovered,
        knowledgeText,
      ].join('\n'),
    },
    ...request.history,
    { role: 'user', content: request.question },
  ]
}

function fallbackAnswer(locale) {
  return locale === 'en'
    ? 'The handbook does not cover this question. See the further reading section.'
    : '手册没有覆盖这个问题，请查看继续阅读一节。'
}

function parseToolArgs(raw) {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

async function requestCompletion({ config, messages, stream, tools, fetchImpl, signal }) {
  const body = {
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: 1200,
    stream,
  }
  if (tools) body.tools = tools
  if (config.baseUrl === DEFAULT_BASE_URL) body.reasoning_effort = 'low'
  if (isDeepSeekBase(config.baseUrl)) body.thinking = { type: 'disabled' }
  const timeout = AbortSignal.timeout(60_000)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  let response
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: combined,
    })
  } catch {
    if (signal?.aborted) throw new AssistantError('assistant_cancelled', 499)
    throw new AssistantError('assistant_unavailable', 502)
  }
  if (!response.ok)
    throw new AssistantError(
      response.status === 429 ? 'assistant_rate_limited' : 'assistant_unavailable',
      response.status === 429 ? 429 : 502
    )
  return response
}

async function readJsonMessage(response) {
  const payload = await response.json()
  if (!isRecord(payload)) throw new AssistantError('assistant_unavailable', 502)
  return payload.choices?.[0]?.message
}

function applyToolCallDelta(toolCalls, deltaCalls) {
  for (const call of deltaCalls) {
    const index = Number.isInteger(call?.index) ? call.index : 0
    toolCalls[index] ??= { id: '', type: 'function', function: { name: '', arguments: '' } }
    if (typeof call.id === 'string' && call.id) toolCalls[index].id = call.id
    if (typeof call.function?.name === 'string') toolCalls[index].function.name += call.function.name
    if (typeof call.function?.arguments === 'string') toolCalls[index].function.arguments += call.function.arguments
  }
}

async function readStreamMessage(response, { onToken, signal }) {
  const contentType = String(response.headers.get('content-type') || '')
  if (!contentType.includes('text/event-stream') || !response.body)
    return { message: await readJsonMessage(response), streamed: false }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  const toolCalls = []
  try {
    while (true) {
      if (signal?.aborted) throw new AssistantError('assistant_cancelled', 499)
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (!data || data === '[DONE]') continue
        let payload
        try {
          payload = JSON.parse(data)
        } catch {
          continue
        }
        const delta = payload?.choices?.[0]?.delta ?? payload?.choices?.[0]?.message ?? {}
        if (Array.isArray(delta.tool_calls) && delta.tool_calls.length) applyToolCallDelta(toolCalls, delta.tool_calls)
        if (typeof delta.content === 'string' && delta.content) {
          content += delta.content
          if (!toolCalls.length) onToken?.(delta.content)
        }
      }
    }
  } catch (error) {
    if (error instanceof AssistantError) throw error
    if (signal?.aborted) throw new AssistantError('assistant_cancelled', 499)
    throw new AssistantError('assistant_unavailable', 502)
  }
  const completedTools = toolCalls.filter(Boolean)
  if (completedTools.length)
    return { message: { tool_calls: completedTools, content: content || null }, streamed: false }
  return { message: { content }, streamed: true }
}

function applyToolCalls(messages, toolCalls, knowledge, request, toolCount) {
  if (toolCount + toolCalls.length > 4) throw new AssistantError('assistant_tool_limit', 502)
  messages.push({
    role: 'assistant',
    content: null,
    tool_calls: toolCalls.map((call) => ({
      id: call.id,
      type: 'function',
      function: { name: call.function?.name, arguments: call.function?.arguments ?? '{}' },
    })),
  })
  let nextCount = toolCount
  for (const call of toolCalls) {
    nextCount += 1
    messages.push({
      role: 'tool',
      tool_call_id: call.id,
      content: JSON.stringify(
        runAssistantTool(call.function?.name, parseToolArgs(call.function?.arguments), knowledge, request)
      ),
    })
  }
  return nextCount
}

async function completeChat({
  request,
  env = process.env,
  fetchImpl = globalThis.fetch,
  signal,
  stream = false,
  onEvent,
  knowledge = loadAssistantKnowledge(),
}) {
  const config = resolveAssistantConfig(env)
  if (!config.configured) throw new AssistantError('assistant_not_configured', 503)
  const retrieval = retrieveFoundation(request.question, knowledge, request)
  const citations = citationsOf(retrieval.sections)
  const commands = commandsOf(retrieval.sections)
  const reading = readingOf(retrieval.sections)
  if (onEvent) for (const citation of citations) onEvent('citation', citation)

  const messages = buildMessages(request, retrieval, knowledge)
  let toolCalls = 0
  let answer = ''
  let streamed = false

  while (toolCalls <= 4) {
    const response = await requestCompletion({
      config,
      messages,
      stream,
      tools: TOOLS,
      fetchImpl,
      signal,
    })
    const result = stream
      ? await readStreamMessage(response, {
          onToken: (text) => {
            streamed = true
            answer += text
            onEvent?.('token', { text })
          },
          signal,
        })
      : { message: await readJsonMessage(response), streamed: false }
    const message = result.message
    if (Array.isArray(message?.tool_calls) && message.tool_calls.length) {
      toolCalls = applyToolCalls(messages, message.tool_calls, knowledge, request, toolCalls)
      continue
    }
    if (!result.streamed) answer = String(message?.content ?? '').trim()
    else answer = answer.trim()
    break
  }

  if (!answer) answer = fallbackAnswer(request.locale)
  if (stream && !streamed) {
    for (const text of answer.match(/[\s\S]{1,24}/g) ?? [answer]) onEvent?.('token', { text })
  }
  if (onEvent) {
    for (const command of commands) onEvent('command', { command })
    onEvent('done', { ok: true })
  }
  return { answer, citations, commands, reading, retrieval }
}

module.exports = {
  AssistantError,
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  isDeepSeekBase,
  resolveAssistantConfig,
  normalizeChatRequest,
  completeChat,
}
