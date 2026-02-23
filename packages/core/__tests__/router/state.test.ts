import { describe, test, expect } from "bun:test"
import { effect } from "../../src/signal.ts"
import { createRouterState } from "../../src/router/state.ts"
import { compilePath } from "../../src/router/match.ts"
import type { Route } from "../../src/router/types.ts"

function makeRoute(path: string): Route {
  const { pattern, paramNames } = compilePath(path)
  return {
    path,
    component: (() => ({})) as any,
    _pattern: pattern,
    _paramNames: paramNames,
  }
}

describe("createRouterState", () => {
  test("초기 상태는 빈 경로이다", () => {
    const mgr = createRouterState([makeRoute("/")])
    expect(mgr.state().path).toBe("")
    expect(mgr.state().match).toBeNull()
  })

  test("update로 경로를 변경하면 state가 갱신된다", () => {
    const mgr = createRouterState([makeRoute("/"), makeRoute("/about")])
    mgr.update("/about")
    expect(mgr.state().path).toBe("/about")
    expect(mgr.state().match).not.toBeNull()
    expect(mgr.state().match!.route.path).toBe("/about")
  })

  test("파라미터가 있는 경로를 매칭하면 params가 추출된다", () => {
    const mgr = createRouterState([makeRoute("/users/$userId")])
    mgr.update("/users/42")
    expect(mgr.currentParams()).toEqual({ userId: "42" })
  })

  test("라우트 변경 시 effect가 반응한다", () => {
    const mgr = createRouterState([makeRoute("/"), makeRoute("/about")])
    const paths: string[] = []

    effect(() => {
      paths.push(mgr.currentPath())
    })

    expect(paths).toEqual([""])
    mgr.update("/about")
    expect(paths).toEqual(["", "/about"])
  })

  test("매칭되지 않는 경로는 match가 null이다", () => {
    const mgr = createRouterState([makeRoute("/")])
    mgr.update("/nonexistent")
    expect(mgr.state().match).toBeNull()
    expect(mgr.state().path).toBe("/nonexistent")
  })

  test("currentMatch는 computed로 파생된다", () => {
    const mgr = createRouterState([makeRoute("/"), makeRoute("/users/$userId")])
    expect(mgr.currentMatch()).toBeNull()

    mgr.update("/users/7")
    expect(mgr.currentMatch()!.route.path).toBe("/users/$userId")
    expect(mgr.currentMatch()!.params).toEqual({ userId: "7" })
  })
})
