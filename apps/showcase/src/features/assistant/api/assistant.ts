import { readCsrfToken, type EnterpriseSession } from '@pro-react-admin/auth/browser'
import { getEnv } from '@platform/config/env'
import { parseAssistantSse, type AssistantCitation, type AssistantTurn } from '../model/stream'

export class AssistantClientError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'AssistantClientError'
  }
}

export interface AssistantChatRequest {
  question: string
  history: AssistantTurn[]
  projectId: string
  route: string
  authMode: 'enterprise' | 'mock'
  locale: 'zh' | 'en'
}

export async function chatAssistant(
  session: EnterpriseSession,
  request: AssistantChatRequest,
  handlers: {
    onCitation?: (citation: AssistantCitation) => void
    onToken?: (text: string) => void
    onCommand?: (command: string) => void
  } = {},
  signal?: AbortSignal
) {
  let response: Response
  try {
    response = await fetch(`${getEnv('APP_BASE_URL').replace(/\/+$/, '')}/api/ai/assistant/chat`, {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        'X-Tenant-ID': session.tenantId,
        ...(readCsrfToken() ? { 'X-CSRF-Token': readCsrfToken() as string } : {}),
      },
      body: JSON.stringify({
        question: request.question,
        history: request.history.map(({ role, content }) => ({ role, content })),
        projectId: request.projectId,
        route: request.route,
        authMode: request.authMode,
        locale: request.locale,
      }),
      credentials: 'include',
      cache: 'no-store',
      signal,
    })
  } catch {
    if (signal?.aborted) throw new AssistantClientError('assistant_cancelled')
    throw new AssistantClientError('network')
  }
  if (!response.ok) {
    let code = response.status === 503 ? 'assistant_not_configured' : 'assistant_unavailable'
    try {
      const payload: unknown = await response.json()
      if (payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string')
        code = payload.error
    } catch {
      // Keep the status-derived code.
    }
    throw new AssistantClientError(code)
  }
  if (!response.body) throw new AssistantClientError('assistant_unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parsed = parseAssistantSse(buffer)
    buffer = parsed.rest
    for (const event of parsed.events) {
      const data = event.data as Record<string, unknown>
      if (event.event === 'citation' && typeof data.sectionId === 'string' && typeof data.title === 'string')
        handlers.onCitation?.({ sectionId: data.sectionId, title: data.title })
      else if (event.event === 'token' && typeof data.text === 'string') handlers.onToken?.(data.text)
      else if (event.event === 'command' && typeof data.command === 'string') handlers.onCommand?.(data.command)
      else if (event.event === 'error')
        throw new AssistantClientError(typeof data.error === 'string' ? data.error : 'assistant_unavailable')
    }
  }
}
