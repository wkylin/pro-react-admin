import { clientEnvKeys } from './client-env.js'

/**
 * Build the explicit environment surface that may be embedded in browser code.
 * Values such as OAuth client secrets and account passwords must stay server-side.
 *
 * @param {{ mode: string, project: string, source?: Record<string, string | undefined> }} options
 * @returns {Record<string, string>}
 */
export function createPublicEnv({ mode, project, source = {} }) {
  const result = {
    NODE_ENV: source.NODE_ENV || (mode === 'production' ? 'production' : 'development'),
    PROJECT: project,
  }

  for (const key of clientEnvKeys) {
    const value = source[key]
    if (value !== undefined) result[key] = value
  }

  // Showcase filter starts read ENTERPRISE_LOCAL_DEMO from local env files.
  // The browser only receives the allowlisted flag, and only in local development.
  if (
    project === 'showcase' &&
    result.NODE_ENV !== 'production' &&
    !source.VERCEL &&
    source.ENTERPRISE_LOCAL_DEMO === 'true'
  )
    result.REACT_APP_ENTERPRISE_LOCAL_DEMO = 'true'

  return result
}
