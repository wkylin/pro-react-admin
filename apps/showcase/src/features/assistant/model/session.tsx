import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'
import { getEnv } from '@platform/config/env'
import demoAccount from '@platform/auth/mocks/enterpriseDemo'
import { useSessionIdentity, type EnterpriseSession } from '@pro-react-admin/auth/browser'
import { connectSearchService, disconnectSearchService } from '../../../pages/aiWorkbench/playground/connection'
import { AssistantClientError, chatAssistant, type AssistantChatRequest } from '../api/assistant'
import type { AssistantCitation, AssistantTurn } from './stream'

interface AssistantSessionValue {
  turns: AssistantTurn[]
  draft: string
  pending: boolean
  connecting: boolean
  ready: boolean
  error?: string
  setDraft: (value: string) => void
  ask: (question: string, context: Omit<AssistantChatRequest, 'question' | 'history'>) => Promise<void>
  stop: () => void
}

const AssistantSessionContext = createContext<AssistantSessionValue | null>(null)

export function AssistantProvider({ children }: PropsWithChildren) {
  const identity = useSessionIdentity()
  const localDemo = getEnv('REACT_APP_ENTERPRISE_LOCAL_DEMO') === 'true'
  const [turns, setTurns] = useState<AssistantTurn[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [connecting, setConnecting] = useState(localDemo)
  const [error, setError] = useState<string>()
  const sessionRef = useRef<EnterpriseSession | undefined>(undefined)
  const abortRef = useRef<AbortController | undefined>(undefined)
  const [connected, setConnected] = useState(false)

  const release = useCallback(() => {
    abortRef.current?.abort()
    const previous = sessionRef.current
    sessionRef.current = undefined
    setConnected(false)
    if (previous) void disconnectSearchService(previous).catch(() => undefined)
    setTurns([])
    setDraft('')
    setPending(false)
  }, [])

  useEffect(() => {
    if (!localDemo) {
      setConnecting(false)
      setError('needs_enterprise')
      return
    }
    const controller = new AbortController()
    setConnecting(true)
    void connectSearchService(demoAccount, { signal: controller.signal })
      .then((result) => {
        if ('totpRequired' in result) {
          setError('needs_enterprise')
          return
        }
        sessionRef.current = result
        setConnected(true)
        setError(undefined)
      })
      .catch(() => setError('needs_enterprise'))
      .finally(() => setConnecting(false))
    return () => {
      controller.abort()
      release()
    }
  }, [identity, localDemo, release])

  const ask = useCallback(
    async (question: string, context: Omit<AssistantChatRequest, 'question' | 'history'>) => {
      const session = sessionRef.current
      const trimmed = question.trim()
      if (!session || !trimmed || pending) return
      const history = turns.slice(-16).map(({ role, content }) => ({ role, content }))
      const controller = new AbortController()
      abortRef.current = controller
      setPending(true)
      setError(undefined)
      setDraft('')
      setTurns((current) => [...current, { role: 'user', content: trimmed }, { role: 'assistant', content: '' }])
      const citations: AssistantCitation[] = []
      const commands: string[] = []
      try {
        await chatAssistant(
          session,
          { question: trimmed, history, ...context },
          {
            onCitation: (citation) => {
              citations.push(citation)
              setTurns((current) => {
                const next = [...current]
                const last = next.at(-1)
                if (last?.role === 'assistant') next[next.length - 1] = { ...last, citations: [...citations] }
                return next
              })
            },
            onToken: (text) => {
              setTurns((current) => {
                const next = [...current]
                const last = next.at(-1)
                if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: `${last.content}${text}` }
                return next
              })
            },
            onCommand: (command) => {
              commands.push(command)
              setTurns((current) => {
                const next = [...current]
                const last = next.at(-1)
                if (last?.role === 'assistant') next[next.length - 1] = { ...last, commands: [...commands] }
                return next
              })
            },
          },
          controller.signal
        )
      } catch (caught) {
        if (controller.signal.aborted) {
          setTurns((current) =>
            current.filter(
              (turn, index) => !(index === current.length - 1 && turn.role === 'assistant' && !turn.content)
            )
          )
        } else {
          setError(caught instanceof AssistantClientError ? caught.code : 'assistant_unavailable')
          setTurns((current) => current.slice(0, -1))
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = undefined
        setPending(false)
      }
    },
    [pending, turns]
  )

  const value = useMemo(
    () => ({
      turns,
      draft,
      pending,
      connecting,
      ready: connected && !connecting,
      error,
      setDraft,
      ask,
      stop: () => abortRef.current?.abort(),
    }),
    [ask, connected, connecting, draft, error, pending, turns]
  )
  return <AssistantSessionContext.Provider value={value}>{children}</AssistantSessionContext.Provider>
}

export function useAssistantSession() {
  const value = useContext(AssistantSessionContext)
  if (!value) throw new Error('AssistantProvider required')
  return value
}
