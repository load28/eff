// eff - Route Matching
// Converts path patterns to RegExp and matches URLs

import type { Route, RouteMatch } from "./types.ts"

export function compilePath(path: string): { pattern: RegExp; paramNames: string[] } {
  const paramNames: string[] = []

  const regexStr = path
    .split("/")
    .map((segment) => {
      if (segment.startsWith("$")) {
        paramNames.push(segment.slice(1))
        return "([^/]+)"
      }
      return escapeRegex(segment)
    })
    .join("/")

  const pattern = new RegExp(`^${regexStr}/?$`)
  return { pattern, paramNames }
}

export function matchPath(
  pathname: string,
  pattern: RegExp,
  paramNames: string[]
): Record<string, string> | null {
  const match = pathname.match(pattern)
  if (!match) return null

  const params: Record<string, string> = {}
  for (let i = 0; i < paramNames.length; i++) {
    const value = match[i + 1]
    if (value === undefined) return null
    params[paramNames[i]!] = decodeURIComponent(value)
  }
  return params
}

export function findMatch(
  routes: Route<any, any, any>[],
  pathname: string
): RouteMatch | null {
  for (const route of routes) {
    const params = matchPath(pathname, route._pattern, route._paramNames)
    if (params !== null) {
      return { route, params }
    }
  }
  return null
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
