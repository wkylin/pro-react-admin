import { readCsrfToken, readEnterpriseSession } from '@pro-react-admin/auth/browser'
import { getEnv } from '@platform/config/env'
import { parseAssistantSse, type AssistantCitation, type AssistantTurn } from '../model/stream'

export class AssistantClientError extends Error {
  constructor(
    public readonly code: string,
    public readonly retryAfter?: number
  ) {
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

export interface AssistantChatHandlers {
  onCitation?: (citation: AssistantCitation) => void
  onToken?: (text: string) => void
  onCommand?: (command: string) => void
}

function apiBase() {
  return getEnv('APP_BASE_URL').replace(/\/+$/, '')
}

async function readError(response: Response): Promise<AssistantClientError> {
  let code =
    response.status === 401
      ? 'unauthorized'
      : response.status === 403
        ? 'forbidden'
        : response.status === 429
          ? 'assistant_rate_limited'
          : response.status === 503
            ? 'assistant_not_configured'
            : 'assistant_unavailable'
  try {
    const payload: unknown = await response.json()
    if (payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string')
      code = payload.error
  } catch {
    // Keep the status-derived code when the body is not JSON.
  }
  const retryAfter = Number(response.headers.get('Retry-After'))
  return new AssistantClientError(code, Number.isFinite(retryAfter) ? retryAfter : undefined)
}

export async function chatAssistant(
  request: AssistantChatRequest,
  handlers: AssistantChatHandlers = {},
  signal?: AbortSignal
): Promise<{ answer: string; citations: AssistantCitation[]; commands: string[] }> {
  const session = readEnterpriseSession()
  if (!session) throw new AssistantClientError('unauthorized')
  let response: Response
  try {
    response = await fetch(`${apiBase()}/api/ai/assistant/chat`, {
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
  if (!response.ok) throw await readError(response)
  if (!response.body) throw new AssistantClientError('assistant_unavailable')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let answer = ''
  const citations: AssistantCitation[] = []
  const commands: string[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parsed = parseAssistantSse(buffer)
    buffer = parsed.rest
    for (const event of parsed.events) {
      const data = event.data as Record<string, unknown>
      if (event.event === 'citation' && typeof data.sectionId === 'string' && typeof data.title === 'string') {
        const citation = { sectionId: data.sectionId, title: data.title }
        citations.push(citation)
        handlers.onCitation?.(citation)
      } else if (event.event === 'token' && typeof data.text === 'string') {
        answer += data.text
        handlers.onToken?.(data.text)
      } else if (event.event === 'command' && typeof data.command === 'string') {
        commands.push(data.command)
        handlers.onCommand?.(data.command)
      } else if (event.event === 'error') {
        throw new AssistantClientError(typeof data.error === 'string' ? data.error : 'assistant_unavailable')
      }
    }
  }
  return { answer, citations, commands }
}
