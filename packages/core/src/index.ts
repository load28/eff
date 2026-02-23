// eff - Effect-TS based Frontend Framework
// "암묵적인 것을 명시적으로, 런타임을 컴파일 타임으로"

// Layer 1: Reactive Core
export { signal, computed, effect, batch, untrack } from "./signal.ts"
export type { Signal, ReadonlySignal } from "./signal.ts"

// Layer 2: Effect Integration
export { toSignal, Result } from "./effect-signal.ts"

// Layer 3: Component System
export { h, component, mount, Show, For } from "./component.ts"
export type { VNode } from "./component.ts"

// Layer 5: Routing
export {
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
  Link,
  buildPath,
  createBrowserHistory,
  createMemoryHistory,
} from "./router/index.ts"
export type {
  PathParams,
  Route,
  Router,
  RouterState,
  RouteMatch,
  LinkProps,
  HistoryManager,
} from "./router/index.ts"

// Layer 3b: Compiled Runtime Helpers
export { _$show, _$for, _$insert, mountDom } from "./runtime.ts"

// Utilities
export { ref } from "./ref.ts"
export type { Ref } from "./ref.ts"
