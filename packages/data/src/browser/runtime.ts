export interface RequestRuntime {
  readStoredToken(): string | null
  readEnterpriseSession(): { token?: string; tenantId: string } | null
  readCsrfToken?: () => string | null
  getRequestIdentity(authorization?: string): string | { token?: string; tenantId?: string }
  handleAuthenticationFailure(status?: number, code?: number | string, identity?: string): void
  showMessage:
    | ((type: string, content: string) => void)
    | {
        error(content: string): void
      }
  logger: {
    warn: (...args: unknown[]) => void
    info: (...args: unknown[]) => void
    error: (...args: unknown[]) => void
    log?: (...args: unknown[]) => void
  }
  getSessionIdentity?: () => string
}

const noop = () => undefined

const defaultRuntime: RequestRuntime = {
  readStoredToken: () => null,
  readEnterpriseSession: () => null,
  readCsrfToken: () => null,
  getRequestIdentity: () => '',
  handleAuthenticationFailure: noop,
  showMessage: noop,
  logger: {
    warn: noop,
    info: noop,
    error: noop,
    log: noop,
  },
}

let current: RequestRuntime = defaultRuntime

export function configureRequestRuntime(runtime: RequestRuntime): void {
  current = {
    ...defaultRuntime,
    ...runtime,
    logger: { ...defaultRuntime.logger, ...runtime.logger },
  }
}

export function getRequestRuntime(): RequestRuntime {
  return current
}

export const requestRuntime = {
  readStoredToken: () => current.readStoredToken(),
  readEnterpriseSession: () => current.readEnterpriseSession(),
  readCsrfToken: () => current.readCsrfToken?.() ?? null,
  getRequestIdentity: (authorization?: string) => current.getRequestIdentity(authorization),
  handleAuthenticationFailure: (status?: number, code?: number | string, identity?: string) =>
    current.handleAuthenticationFailure(status, code, identity),
  showError: (content: string) => {
    const showMessage = current.showMessage
    if (typeof showMessage === 'function') {
      showMessage('error', content)
      return
    }
    showMessage.error(content)
  },
  getSessionIdentity: () => {
    if (typeof current.getSessionIdentity === 'function') return current.getSessionIdentity()
    const session = current.readEnterpriseSession()
    return session ? `tenant:${session.tenantId}` : `token:${current.readStoredToken() || ''}`
  },
  logger: {
    log: (...args: unknown[]) => (current.logger.log ?? current.logger.info)(...args),
    warn: (...args: unknown[]) => current.logger.warn(...args),
    info: (...args: unknown[]) => current.logger.info(...args),
    error: (...args: unknown[]) => current.logger.error(...args),
  },
}
