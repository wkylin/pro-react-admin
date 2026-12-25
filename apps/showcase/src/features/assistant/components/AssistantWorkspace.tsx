import { Alert, Button, Empty, Space, Tag, Typography, theme } from 'antd'
import { CopyOutlined } from '@ant-design/icons'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import { getEnv } from '@platform/config/env'
import { useAssistantSession } from '../model/session'
import type { AssistantTurn } from '../model/stream'
import styles from './AssistantComposer.module.less'

const examples = ['exampleStart', 'exampleLogin', 'exampleOidc'] as const

function errorKey(code?: string) {
  if (code === 'needs_enterprise' || code === 'enterprise_not_configured') return 'assistant.needsEnterprise'
  if (code === 'unauthorized') return 'assistant.errorUnauthorized'
  if (code === 'forbidden') return 'assistant.errorForbidden'
  if (code === 'assistant_not_configured') return 'assistant.errorUnconfigured'
  if (code === 'assistant_rate_limited') return 'assistant.errorRateLimited'
  if (code === 'network') return 'assistant.errorNetwork'
  return 'assistant.errorGeneric'
}

function nodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (node && typeof node === 'object' && 'props' in node) {
    return nodeText((node as { props?: { children?: ReactNode } }).props?.children)
  }
  return ''
}

function CopyButton({ text, label, copiedLabel }: { text: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      size="small"
      icon={<CopyOutlined />}
      aria-label={copied ? copiedLabel : label}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1600)
        })
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  )
}

function MarkdownAnswer({ content }: { content: string }) {
  const { t } = useTranslation()
  const {
    token: { colorBorderSecondary, colorFillAlter, borderRadius, fontSizeSM, marginXS },
  } = theme.useToken()
  return (
    <div style={{ overflowWrap: 'anywhere', lineHeight: 1.7 }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
          pre: ({ children }) => (
            <div
              style={{
                margin: `${marginXS}px 0`,
                border: `1px solid ${colorBorderSecondary}`,
                borderRadius,
                background: colorFillAlter,
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: marginXS }}>
                <CopyButton
                  text={nodeText(children).replace(/\n$/, '')}
                  label={t('assistant.copyCode')}
                  copiedLabel={t('assistant.copiedCode')}
                />
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: marginXS,
                  overflowX: 'auto',
                  fontSize: fontSizeSM,
                }}
              >
                {children}
              </pre>
            </div>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

function TurnBubble({ turn, pending, last }: { turn: AssistantTurn; pending: boolean; last: boolean }) {
  const { t } = useTranslation()
  const {
    token: {
      colorBorderSecondary,
      colorFillAlter,
      colorPrimaryBg,
      colorPrimaryBorder,
      borderRadiusLG,
      marginSM,
      marginXS,
      paddingSM,
      paddingMD,
    },
  } = theme.useToken()
  const user = turn.role === 'user'
  const thinking = !user && pending && last && !turn.content
  return (
    <article
      style={{
        alignSelf: user ? 'flex-end' : 'stretch',
        width: user ? 'min(88%, 100%)' : '100%',
        border: `1px solid ${user ? colorPrimaryBorder : colorBorderSecondary}`,
        borderRadius: borderRadiusLG,
        background: user ? colorPrimaryBg : colorFillAlter,
        padding: `${paddingSM}px ${paddingMD}px`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: marginXS }}>
        <Typography.Text strong>{user ? t('assistant.you') : t('assistant.title')}</Typography.Text>
        {!user && turn.content ? (
          <CopyButton text={turn.content} label={t('assistant.copyAnswer')} copiedLabel={t('assistant.copiedAnswer')} />
        ) : null}
      </div>
      {user ? (
        <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{turn.content}</Typography.Paragraph>
      ) : (
        <MarkdownAnswer content={turn.content || (thinking ? t('assistant.thinking') : '')} />
      )}
      {!user && turn.citations?.length ? (
        <Space wrap style={{ marginTop: marginSM }}>
          <Typography.Text type="secondary">{t('assistant.citations')}</Typography.Text>
          {turn.citations.map((citation) => (
            <Tag key={citation.sectionId}>{citation.title}</Tag>
          ))}
        </Space>
      ) : null}
      {!user && turn.commands?.length ? (
        <Space orientation="vertical" size={4} style={{ width: '100%', marginTop: marginSM }}>
          <Typography.Text type="secondary">{t('assistant.commands')}</Typography.Text>
          {turn.commands.map((command) => (
            <Space key={command} wrap>
              <Typography.Text code>{command}</Typography.Text>
              <CopyButton text={command} label={t('assistant.copy')} copiedLabel={t('assistant.copied')} />
            </Space>
          ))}
        </Space>
      ) : null}
    </article>
  )
}

export function AssistantWorkspace({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const session = useAssistantSession()
  const listRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const composerId = useId()
  const {
    token: { marginSM, paddingSM },
  } = theme.useToken()
  const projectId = getEnv('PROJECT', 'showcase')
  const locale = i18n.language.startsWith('en') ? 'en' : 'zh'
  const blocked = session.pending || !session.ready

  const submit = () => {
    void session.ask(session.draft, {
      projectId,
      route: location.pathname,
      authMode: getEnv('REACT_APP_USE_MOCK', 'true') === 'false' ? 'enterprise' : 'mock',
      locale,
    })
  }

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!blocked) submit()
    }
  }

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [session.error, session.pending, session.turns])

  useLayoutEffect(() => {
    const element = editorRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(160, Math.max(64, element.scrollHeight))}px`
  }, [session.draft])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: marginSM,
        width: '100%',
        maxWidth: compact ? undefined : 800,
        flex: compact ? undefined : 1,
        height: '100%',
        minHeight: 0,
      }}
    >
      {compact ? (
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          {t('assistant.description')}
        </Typography.Paragraph>
      ) : null}
      <Typography.Text type="secondary">
        {t('assistant.context', { project: projectId, route: location.pathname })}
      </Typography.Text>
      {session.connecting ? <Alert type="info" showIcon title={t('assistant.connecting')} /> : null}
      <div
        ref={listRef}
        role="log"
        aria-label={t('assistant.title')}
        aria-live="polite"
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          gap: marginSM,
          minHeight: 0,
          overflowY: 'auto',
          paddingRight: paddingSM,
        }}
      >
        {session.turns.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('assistant.empty')}>
            <Space wrap>
              {examples.map((key) => (
                <Button key={key} onClick={() => session.setDraft(t(`assistant.${key}`))}>
                  {t(`assistant.${key}`)}
                </Button>
              ))}
            </Space>
          </Empty>
        ) : (
          session.turns.map((turn, index) => (
            <TurnBubble
              key={`${turn.role}-${index}`}
              turn={turn}
              pending={session.pending}
              last={index === session.turns.length - 1}
            />
          ))
        )}
      </div>
      {session.error ? <Alert type="error" showIcon title={t(errorKey(session.error))} /> : null}
      <div className={styles.root}>
        <div className={styles.card}>
          <textarea
            ref={editorRef}
            className={styles.editor}
            aria-label={t('assistant.placeholder')}
            aria-describedby={`${composerId}-hint ${composerId}-count`}
            placeholder={t('assistant.placeholder')}
            rows={2}
            value={session.draft}
            maxLength={1000}
            disabled={blocked}
            onChange={(event) => session.setDraft(event.target.value)}
            onKeyDown={onComposerKeyDown}
          />
          <div className={styles.toolbar}>
            {session.pending ? (
              <button type="button" className={styles.stopButton} onClick={session.stop}>
                {t('assistant.stop')}
              </button>
            ) : null}
            <button
              type="button"
              className={styles.sendButton}
              aria-label={t('assistant.send')}
              disabled={!session.draft.trim() || blocked}
              aria-busy={session.pending}
              onClick={submit}
            >
              <Send size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={styles.metaLine}>
          <span id={`${composerId}-hint`} className={styles.hint}>
            {t('assistant.shortcut')}
          </span>
          <span id={`${composerId}-count`} className={styles.count} aria-label={t('assistant.length')}>
            {session.draft.length}/1000
          </span>
        </div>
      </div>
    </div>
  )
}
