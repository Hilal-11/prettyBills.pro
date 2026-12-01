import * as React from "react"

/** App layout switches to the mobile sheet at widths below this. */
export const MOBILE_BREAKPOINT = 768

/** The `matchMedia` query whose `change` event fires when the layout crosses the breakpoint. */
export function mobileMediaQuery(breakpoint: number = MOBILE_BREAKPOINT) {
  return `(max-width: ${breakpoint - 1}px)`
}

/** Pure read of the viewport, so the boundary stays testable without a DOM. */
export function isNarrowViewport(width: number, breakpoint: number = MOBILE_BREAKPOINT) {
  return width < breakpoint
}

/**
 * True when the app should render the mobile layout.
 *
 * `useSyncExternalStore` subscribes to `matchMedia` and reads the viewport during
 * render, so the value is correct on the first paint instead of arriving on the
 * commit after an effect. Reading it from `window.innerWidth` in an effect was the
 * reason this hook used to trip `react-hooks/set-state-in-effect`.
 *
 * `getServerSnapshot` returns false so the server and the first client render agree,
 * which is what keeps `matchMedia` from causing a hydration mismatch.
 */
export function useIsMobile() {
  const subscribe = React.useCallback((onStoreChange: () => void) => {
    const mql = window.matchMedia(mobileMediaQuery(MOBILE_BREAKPOINT))
    mql.addEventListener("change", onStoreChange)
    return () => mql.removeEventListener("change", onStoreChange)
  }, [])

  return React.useSyncExternalStore(
    subscribe,
    () => isNarrowViewport(window.innerWidth, MOBILE_BREAKPOINT),
    () => false,
  )
}