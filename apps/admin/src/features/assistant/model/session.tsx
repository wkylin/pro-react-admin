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
import { useSessionIdentity } from '@pro-react-admin/auth/browser'
import { chatAssistant, AssistantClientError, type AssistantChatRequest } from '../api/assistant'
import type { AssistantCitation, AssistantTurn } from './stream'

interface AssistantSessionValue {
  turns: AssistantTurn[]
  draft: string
  pending: boolean
  error?: string
  setDraft: (value: string) => void
  ask: (question: string, context: Omit<AssistantChatRequest, 'question' | 'history'>) => Promise<void>
  stop: () => void
  clear: () => void
}

const AssistantSessionContext = createContext<AssistantSessionValue | null>(null)

export function AssistantProvider({ children }: PropsWithChildren) {
  const identity = useSessionIdentity()
  const [turns, setTurns] = useState<AssistantTurn[]>([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const abortRef = useRef<AbortController | undefined>(undefined)
  const identityRef = useRef(identity)

  const clear = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = undefined
    setTurns([])
    setDraft('')
    setPending(false)
    setError(undefined)
  }, [])

  useEffect(() => {
    if (identityRef.current !== identity) {
      identityRef.current = identity
      clear()
    }
  }, [clear, identity])

  const stop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const ask = useCallback(
    async (question: string, context: Omit<AssistantChatRequest, 'question' | 'history'>) => {
      const trimmed = question.trim()
      if (!trimmed || pending) return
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
          const code = caught instanceof AssistantClientError ? caught.code : 'assistant_unavailable'
          setError(code)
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
    () => ({ turns, draft, pending, error, setDraft, ask, stop, clear }),
    [ask, clear, draft, error, pending, stop, turns]
  )
  return <AssistantSessionContext.Provider value={value}>{children}</AssistantSessionContext.Provider>
}

export function useAssistantSession() {
  const value = useContext(AssistantSessionContext)
  if (!value) throw new Error('AssistantProvider required')
  return value
}
