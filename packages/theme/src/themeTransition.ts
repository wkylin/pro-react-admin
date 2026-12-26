import { flushSync } from 'react-dom'

export interface ThemeTransitionOrigin {
  x: number
  y: number
}

let activeTransition: { transition: ViewTransition; applyUpdate: () => void } | undefined

export function finishThemeTransition() {
  const active = activeTransition
  if (!active) return
  activeTransition = undefined
  active.transition.skipTransition()
  // A second action can arrive before the browser calls the first update callback.
  active.applyUpdate()
}

/** Keep the old appearance visible while React commits the new theme for the snapshot. */
export function transitionTheme(update: () => void, next: 'light' | 'dark', origin: ThemeTransitionOrigin) {
  if (
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    typeof document.documentElement.animate !== 'function' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    update()
    return
  }

  finishThemeTransition()
  const root = document.documentElement
  const x = Math.max(0, Math.min(window.innerWidth, Number.isFinite(origin.x) ? origin.x : window.innerWidth / 2))
  const y = Math.max(0, Math.min(window.innerHeight, Number.isFinite(origin.y) ? origin.y : window.innerHeight / 2))
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const small = `circle(0px at ${x}px ${y}px)`
  const large = `circle(${radius}px at ${x}px ${y}px)`
  let updated = false
  const applyUpdate = () => {
    if (updated) return
    updated = true
    flushSync(update)
  }

  // Set the mask before the browser creates its snapshots, so the first frame
  // cannot briefly expose the unmasked new theme before the animation starts.
  root.style.setProperty('--theme-radial-start', next === 'dark' ? small : large)
  root.dataset.themeRadial = next
  let transition: ViewTransition
  try {
    transition = document.startViewTransition(applyUpdate)
  } catch {
    delete root.dataset.themeRadial
    root.style.removeProperty('--theme-radial-start')
    applyUpdate()
    return
  }
  activeTransition = { transition, applyUpdate }
  let animation: Animation | undefined
  void transition.ready.then(
    () => {
      if (activeTransition?.transition !== transition) return
      try {
        animation = root.animate(
          { clipPath: next === 'dark' ? [small, large] : [large, small] },
          {
            duration: 500,
            easing: 'cubic-bezier(0.45, 0, 0.55, 1)',
            fill: 'forwards',
            pseudoElement: next === 'dark' ? '::view-transition-new(root)' : '::view-transition-old(root)',
          }
        )
      } catch {
        transition.skipTransition()
      }
    },
    () => {
      // A skipped or unsupported transition still commits its update callback.
    }
  )
  const cleanup = () => {
    // A filled pseudo-element animation can otherwise affect a later transition
    // with the same snapshot name after the old snapshots have been removed.
    animation?.cancel()
    if (!activeTransition || activeTransition.transition === transition) {
      activeTransition = undefined
      delete root.dataset.themeRadial
      root.style.removeProperty('--theme-radial-start')
    }
  }
  void transition.finished.then(cleanup, cleanup)
}
