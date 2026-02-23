// eff - Router State
// Signal-based reactive router state

import { signal, computed } from "../signal.ts"
import type { ReadonlySignal } from "../signal.ts"
import type { Route, RouteMatch, RouterState } from "./types.ts"
import { findMatch } from "./match.ts"

export interface RouterStateManager {
  readonly state: ReadonlySignal<RouterState>
  readonly currentPath: ReadonlySignal<string>
  readonly currentParams: ReadonlySignal<Record<string, string>>
  readonly currentMatch: ReadonlySignal<RouteMatch | null>
  readonly update: (pathname: string) => void
}

export function createRouterState(
  routes: Route<any, any, any>[]
): RouterStateManager {
  const _state = signal<RouterState>({
    path: "",
    params: {},
    match: null,
  })

  const currentPath = computed(() => _state().path)
  const currentParams = computed(() => _state().params)
  const currentMatch = computed(() => _state().match)

  function update(pathname: string): void {
    const match = findMatch(routes, pathname)
    _state.set({
      path: pathname,
      params: match?.params ?? {},
      match,
    })
  }

  return {
    state: _state,
    currentPath,
    currentParams,
    currentMatch,
    update,
  }
}
