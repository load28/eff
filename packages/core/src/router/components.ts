// eff - Router Components
// createRoute, createRouter, Router, Outlet, Link

import { effect, untrack } from "../signal.ts"
import { h, registerRenderer, _renderVNode } from "../component.ts"
import type { VNode } from "../component.ts"
import type {
  Route,
  RouteMatch,
  Router as RouterType,
  PathParams,
} from "./types.ts"
import type { ReadonlySignal } from "../signal.ts"
import type { Result } from "../effect-signal.ts"
import { createRouterState } from "./state.ts"
import type { HistoryManager } from "./history.ts"
import { createBrowserHistory } from "./history.ts"
import { compilePath } from "./match.ts"
import { getLoaderSignal } from "./loader.ts"

// --- Module-level context ---

interface RouterContext {
  readonly router: RouterType
  readonly history: HistoryManager
}

let _ctx: RouterContext | null = null

// --- buildPath ---

export function buildPath(
  template: string,
  params: Record<string, string>
): string {
  return template.replace(/\$([^/]+)/g, (_, key: string) => {
    const value = params[key]
    if (value === undefined) {
      throw new Error(`Missing param "${key}" for path "${template}"`)
    }
    return encodeURIComponent(value)
  })
}

// --- createRoute ---

export function createRoute<
  TPath extends string,
  TLoaderData = unknown,
  TLoaderError = unknown,
>(config: {
  readonly path: TPath
  readonly component: (props: {
    readonly params: PathParams<TPath>
    readonly loaderData: ReadonlySignal<Result<TLoaderData, TLoaderError>>
  }) => VNode
  readonly loader?: (context: {
    readonly params: PathParams<TPath>
  }) => import("effect").Effect<TLoaderData, TLoaderError, never>
}): Route<TPath, TLoaderData, TLoaderError> {
  const { pattern, paramNames } = compilePath(config.path)
  return {
    path: config.path,
    component: config.component as any,
    loader: config.loader as any,
    _pattern: pattern,
    _paramNames: paramNames,
  }
}

// --- createRouter ---

export function createRouter(options: {
  readonly routes: Route<any, any, any>[]
  readonly history?: HistoryManager
}): RouterType {
  const history = options.history ?? createBrowserHistory()
  const stateManager = createRouterState(options.routes)

  // Initialize with current path
  stateManager.update(history.getCurrentPath())

  // Listen for future navigations
  const unlisten = history.listen((path) => {
    stateManager.update(path)
  })

  function navigate(path: string): void {
    history.push(path)
  }

  function dispose(): void {
    unlisten()
  }

  return {
    state: stateManager.state,
    navigate,
    routes: options.routes,
    dispose,
    _history: history,
  } as RouterType & { _history: HistoryManager }
}

// --- Router Component ---

export function Router(props: {
  readonly router: RouterType
  readonly children?: any[]
}): VNode {
  const router = props.router
  const history = (router as any)._history as HistoryManager

  _ctx = { router, history }

  return h("div", { "data-eff-router": "" }, ...(props.children ?? []))
}

// --- Outlet Component ---

export function Outlet(_props: {}): VNode {
  return {
    tag: "__outlet__",
    props: {},
    children: [],
  }
}

// Register the outlet renderer
registerRenderer("__outlet__", (_vnode: VNode): Node => {
  const fragment = document.createDocumentFragment()
  const startMarker = document.createComment("outlet")
  const endMarker = document.createComment("/outlet")
  fragment.appendChild(startMarker)
  fragment.appendChild(endMarker)

  let currentNodes: Node[] = []

  function clearContent(): void {
    for (const node of currentNodes) {
      node.parentNode?.removeChild(node)
    }
    currentNodes = []
  }

  function renderMatch(match: RouteMatch | null): void {
    if (!match) return

    const loaderSig = getLoaderSignal(match)
    const componentVNode = match.route.component({
      params: match.params,
      loaderData: loaderSig,
    })

    const node = _renderVNode(componentVNode)
    if (node) {
      const parent = endMarker.parentNode
      if (parent) {
        parent.insertBefore(node, endMarker)
      } else {
        fragment.insertBefore(node, endMarker)
      }
      currentNodes.push(node)
    }
  }

  if (_ctx) {
    const routerState = _ctx.router.state

    // Initial render
    untrack(() => renderMatch(routerState().match))

    // Reactive updates on route change
    let isFirst = true
    effect(() => {
      const match = routerState().match
      if (isFirst) {
        isFirst = false
        return
      }
      clearContent()
      untrack(() => renderMatch(match))
    })
  }

  return fragment
})

// --- Link Component ---

export function Link(
  props: { to: string; params?: Record<string, string>; children?: any[] }
): VNode {
  const href = buildPath(props.to, props.params ?? {})

  return h(
    "a",
    {
      href,
      onClick: (e: Event) => {
        e.preventDefault()
        if (_ctx) {
          _ctx.history.push(href)
        }
      },
    },
    ...(props.children ?? [])
  )
}
