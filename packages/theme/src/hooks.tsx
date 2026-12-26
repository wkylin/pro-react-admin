import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useEffect,
  useLayoutEffect,
  useCallback,
  type PropsWithChildren,
} from 'react'
import { getThemeVariables } from './palette'
import tokens from './tokens.json'
import { finishThemeTransition, transitionTheme, type ThemeTransitionOrigin } from './themeTransition'

export type ThemeMode = 'light' | 'dark' | 'system'
export type NavTheme = 'light' | 'dark'
export type LayoutMode = 'side' | 'top' | 'mix'
export type ContentWidth = 'Fluid' | 'Fixed'

export interface ThemeSettings {
  themeMode: ThemeMode
  navTheme: NavTheme
  colorPrimary: string
  layout: LayoutMode
  contentWidth: ContentWidth
  fixedHeader: boolean
  fixSiderbar: boolean
  colorWeak: boolean
  grayMode: boolean
  compactAlgorithm: boolean
  pointerMove: boolean
  magicTrail: boolean
}

export const defaultSettings: ThemeSettings = {
  themeMode: 'light',
  navTheme: 'light',
  colorPrimary: tokens.defaultPrimary,
  layout: 'side',
  contentWidth: 'Fluid',
  fixedHeader: false,
  fixSiderbar: true,
  colorWeak: false,
  grayMode: false,
  compactAlgorithm: false,
  pointerMove: false,
  magicTrail: false,
}

export interface ProThemeContextValue {
  themeSettings: ThemeSettings
  resolvedTheme: 'light' | 'dark'
  setThemeSettings: React.Dispatch<React.SetStateAction<ThemeSettings>>
  updateSettings: (settings: Partial<ThemeSettings>, options?: { origin?: ThemeTransitionOrigin }) => void
}

const ProThemeContext = createContext<ProThemeContextValue | null>(null)

// 保证外部获取到的是非空上下文；若未包裹 Provider 则抛错，便于开发期发现问题
const useProThemeContext = (): ProThemeContextValue => {
  const ctx = useContext(ProThemeContext)
  if (!ctx) {
    throw new Error('useProThemeContext must be used within ProThemeProvider')
  }
  return ctx
}

type ProThemeProviderProps = PropsWithChildren<{
  defaultSettings?: Partial<ThemeSettings>
  projectId: string
}>

const ProThemeProvider: React.FC<ProThemeProviderProps> = ({
  children,
  defaultSettings: initialSettings,
  projectId,
}) => {
  if (!projectId) throw new Error('ProThemeProvider requires projectId')
  const storageKey = `pro-react-admin:${projectId}:theme`
  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true
  )
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) {
        return { ...defaultSettings, ...JSON.parse(stored), ...initialSettings }
      }
    } catch (e) {
      console.warn('Theme preferences unavailable', e)
    }
    return { ...defaultSettings, ...initialSettings }
  })

  const resolvedTheme: 'light' | 'dark' =
    themeSettings.themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeSettings.themeMode
  const themeVariables = useMemo(
    () => getThemeVariables(resolvedTheme, themeSettings.colorPrimary),
    [resolvedTheme, themeSettings.colorPrimary]
  )
  const accessiblePrimaryColor = themeVariables['--wui-color-primary']

  useLayoutEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(themeSettings))
    } catch {
      /* Session preferences still work. */
    }

    // Apply global styles for gray mode and color weak mode
    const html = document.documentElement
    const appearanceChanged = html.dataset.theme !== resolvedTheme
    let firstFrame: number | undefined
    let secondFrame: number | undefined
    if (appearanceChanged) html.setAttribute('data-theme-switching', '')

    // Publish contrast-safe CSS values before exposing the next theme to global styles.
    for (const [name, value] of Object.entries(themeVariables)) html.style.setProperty(name, value)
    html.style.setProperty('--pro-accessible-primary-color', accessiblePrimaryColor)
    html.dataset.theme = resolvedTheme

    if (themeSettings.grayMode) {
      html.style.filter = 'grayscale(1)'
    } else if (themeSettings.colorWeak) {
      html.style.filter = 'invert(80%)'
    } else {
      html.style.filter = ''
    }

    if (appearanceChanged) {
      // Restore normal hover / interaction transitions after the new colors have painted.
      firstFrame = requestAnimationFrame(() => {
        secondFrame = requestAnimationFrame(() => html.removeAttribute('data-theme-switching'))
      })
    }
    return () => {
      if (firstFrame !== undefined) cancelAnimationFrame(firstFrame)
      if (secondFrame !== undefined) cancelAnimationFrame(secondFrame)
      if (appearanceChanged) html.removeAttribute('data-theme-switching')
    }
  }, [themeSettings, resolvedTheme, storageKey, accessiblePrimaryColor, themeVariables])

  // Keep Ant Design, CSS variables and Tailwind dark: utilities in sync with OS changes.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches)
    if (mql.addEventListener) mql.addEventListener('change', handler)
    else if ((mql as any).addListener) (mql as any).addListener(handler)
    return () => {
      if (mql.removeEventListener) mql.removeEventListener('change', handler)
      else if ((mql as any).removeListener) (mql as any).removeListener(handler)
    }
  }, [])

  const updateSettings = useCallback(
    (settings: Partial<ThemeSettings>, options?: { origin?: ThemeTransitionOrigin }) => {
      const update = () => setThemeSettings((prev) => ({ ...prev, ...settings }))
      const nextMode = settings.themeMode
      if (nextMode) finishThemeTransition()
      const nextTheme = nextMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : nextMode
      if (options?.origin && nextTheme && nextTheme !== resolvedTheme) {
        transitionTheme(update, nextTheme, options.origin)
      } else {
        update()
      }
    },
    [resolvedTheme, systemPrefersDark]
  )

  const themeProvider = useMemo<ProThemeContextValue>(
    () => ({ themeSettings, resolvedTheme, setThemeSettings, updateSettings }),
    [themeSettings, resolvedTheme, updateSettings]
  )

  return <ProThemeContext.Provider value={themeProvider}>{children}</ProThemeContext.Provider>
}

export { ProThemeProvider, useProThemeContext }

// 可选的主题 Hook：当未被 Provider 包裹时返回 null（不会抛错）
export const useOptionalProThemeContext = (): ProThemeContextValue | null => {
  return useContext(ProThemeContext)
}
