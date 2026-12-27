export const clientEnvKeys = Object.freeze([
  'NODE_ENV',
  'BUILD_TOOL',
  'PUBLIC_URL',
  'APP_BASE_URL',
  'MFE_PROJECTA_URL',
  'MFE_PROJECTB_URL',
  'IFRAME_ORIGIN',
  'REACT_APP_USE_MOCK',
  'REACT_APP_ENTERPRISE_LOCAL_DEMO',
  'REACT_APP_PUBLIC_TAVILY_ORIGIN',
  'REACT_APP_WEB3FORMS_ACCESS_KEY',
  'REACT_APP_ENCRYPTION_MODE',
  'REACT_APP_RSA_PUBLIC_KEY',
  'PROJECTB_STANDALONE_BASE_URL',
  'PROJECTB_STANDALONE_ORIGIN',
  'SENTRY_DSN',
  'SENTRY_SEND_DEFAULT_PII',
  'SENTRY_ENABLE_REPLAY',
  'SENTRY_TRACES_SAMPLE_RATE',
])

const forbiddenClientKey =
  /(?:^AUTH_|PASSWORD|SECRET|PRIVATE(?:_KEY)?|AES_KEY|ACCESS_TOKEN|AUTH_TOKEN|(?:^|_)TOKEN$|(?:^|_)API_KEY$)/i

export function assertClientEnvKeys(keys = clientEnvKeys) {
  const forbidden = keys.filter((key) => forbiddenClientKey.test(key))
  if (forbidden.length > 0) {
    throw new Error('[build] Sensitive values cannot be exposed to the browser: ' + forbidden.join(', '))
  }
}

assertClientEnvKeys()
