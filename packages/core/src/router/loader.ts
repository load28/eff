// eff - Route Loader Integration
// Runs Effect-TS loaders and exposes results as Signal<Result>

import { toSignal, Result } from "../effect-signal.ts"
import { signal } from "../signal.ts"
import type { Signal } from "../signal.ts"
import type { Result as ResultType } from "../effect-signal.ts"
import type { RouteMatch } from "./types.ts"

export type LoaderSignal = Signal<ResultType<any, any>>

export function executeLoader(match: RouteMatch): LoaderSignal | null {
  const { route, params } = match

  if (!route.loader) {
    return null
  }

  const eff = route.loader({ params })
  return toSignal(eff)
}

const NO_DATA_SIGNAL = signal<ResultType<unknown, never>>(
  Result.success(undefined)
)

export function getLoaderSignal(match: RouteMatch): LoaderSignal {
  return executeLoader(match) ?? (NO_DATA_SIGNAL as LoaderSignal)
}
