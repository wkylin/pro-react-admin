const env = typeof __APP_ENV__ !== 'undefined' ? __APP_ENV__ : typeof process !== 'undefined' ? process.env : {}

export const getEnv = (key, fallback = '') => env[key] ?? fallback
