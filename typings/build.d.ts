declare const __APP_VERSION__: string
declare const __APP_BUILD_TIME__: string
declare const __APP_ENV__: Readonly<Record<string, string | undefined>>
declare const __APP_DEMO__: boolean
declare const __APP_ENTERPRISE__: boolean

interface Window {
  __wuiBootSplash?: {
    done: () => void
    fail: (reason?: string) => void
  }
}
