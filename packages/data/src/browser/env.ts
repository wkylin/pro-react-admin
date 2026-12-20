const env: Readonly<Record<string, string | undefined>> =
  typeof __APP_ENV__ !== 'undefined' ? __APP_ENV__ : typeof process !== 'undefined' ? process.env : {}

export const getEnv = (key: string, fallback = ''): string => env[key] ?? fallback
