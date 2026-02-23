// eff - Router Public API

export type {
  PathParams,
  Route,
  RouteMatch,
  RouterState,
  Router,
  LinkProps,
} from "./types.ts"

export {
  createRoute,
  createRouter,
  Router as RouterProvider,
  Outlet,
  Link,
  buildPath,
} from "./components.ts"

export {
  createBrowserHistory,
  createMemoryHistory,
} from "./history.ts"

export type { HistoryManager } from "./history.ts"
