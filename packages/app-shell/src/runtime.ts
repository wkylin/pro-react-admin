import { createElement, Fragment, type ComponentType, type CSSProperties, type PropsWithChildren } from 'react'

export type AppShellRoute = {
  path?: string
  key?: string
  element?: unknown
  handle?: {
    routePath?: string
    [key: string]: unknown
  }
  children?: AppShellRoute[]
}

export type AppShellSoundBarProps = {
  iconColor?: string
  buttonStyle?: CSSProperties
}

export type AppShellAuthRouter = ComponentType<PropsWithChildren>

type AppShellRuntime = {
  router: AppShellRoute[]
  SoundBar?: ComponentType<AppShellSoundBarProps>
  AuthRouter?: AppShellAuthRouter
}

function PassthroughAuthRouter({ children }: PropsWithChildren) {
  return createElement(Fragment, null, children)
}

const runtime: AppShellRuntime = {
  router: [],
}

export function configureAppShell(options: Partial<AppShellRuntime>) {
  if (options.router) runtime.router = options.router
  if ('SoundBar' in options) runtime.SoundBar = options.SoundBar
  if ('AuthRouter' in options) runtime.AuthRouter = options.AuthRouter
}

export function getAppShellRouter() {
  return runtime.router
}

export function getAppShellSoundBar() {
  return runtime.SoundBar
}

export function getAppShellAuthRouter() {
  return runtime.AuthRouter ?? PassthroughAuthRouter
}
