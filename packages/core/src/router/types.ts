// eff - Type-safe Router Types
// Path param inference at the type level

import type { Effect } from "effect"
import type { VNode } from "../component.ts"
import type { ReadonlySignal } from "../signal.ts"
import type { Result } from "../effect-signal.ts"

// --- Path Parameter Extraction (type-level) ---

type ExtractParams<T extends string> =
  T extends `${string}/$${infer Param}/${infer Rest}`
    ? { [K in Param]: string } & ExtractParams<`/${Rest}`>
    : T extends `${string}/$${infer Param}`
      ? { [K in Param]: string }
      : {}

type Simplify<T> = { [K in keyof T]: T[K] }

export type PathParams<T extends string> = Simplify<ExtractParams<T>>

// --- Route Definition ---

export interface Route<
  TPath extends string = string,
  TLoaderData = unknown,
  TLoaderError = unknown,
> {
  readonly path: TPath
  readonly component: (props: {
    readonly params: PathParams<TPath>
    readonly loaderData: ReadonlySignal<Result<TLoaderData, TLoaderError>>
  }) => VNode
  readonly loader?: (context: {
    readonly params: PathParams<TPath>
  }) => Effect.Effect<TLoaderData, TLoaderError, never>
  readonly _pattern: RegExp
  readonly _paramNames: string[]
}

// --- Route Match ---

export interface RouteMatch {
  readonly route: Route<any, any, any>
  readonly params: Record<string, string>
}

// --- Router State ---

export interface RouterState {
  readonly path: string
  readonly params: Record<string, string>
  readonly match: RouteMatch | null
}

// --- Router Instance ---

export interface Router {
  readonly state: ReadonlySignal<RouterState>
  readonly navigate: (path: string) => void
  readonly routes: Route<any, any, any>[]
  readonly dispose: () => void
}

// --- Link Props ---

type HasParams<T extends string> =
  keyof PathParams<T> extends never ? false : true

export type LinkProps<TPath extends string> =
  HasParams<TPath> extends true
    ? { readonly to: TPath; readonly params: PathParams<TPath>; readonly children?: any[] }
    : { readonly to: TPath; readonly params?: never; readonly children?: any[] }
