import { describe, test, expect } from "bun:test"
import { Effect, Duration } from "effect"
import { executeLoader, getLoaderSignal } from "../../src/router/loader.ts"
import { compilePath } from "../../src/router/match.ts"
import type { Route, RouteMatch } from "../../src/router/types.ts"

function makeRoute(path: string, loader?: any): Route {
  const { pattern, paramNames } = compilePath(path)
  return { path, component: (() => ({})) as any, loader, _pattern: pattern, _paramNames: paramNames }
}

function makeMatch(route: Route, params: Record<string, string>): RouteMatch {
  return { route, params }
}

describe("executeLoader", () => {
  test("loader가 없는 라우트는 null을 반환한다", () => {
    const route = makeRoute("/")
    const result = executeLoader(makeMatch(route, {}))
    expect(result).toBeNull()
  })

  test("동기 loader의 결과를 Signal<Result>로 반환한다", () => {
    const route = makeRoute("/users/$userId", ({ params }: any) =>
      Effect.succeed({ name: "User " + params.userId })
    )
    const sig = executeLoader(makeMatch(route, { userId: "1" }))!
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toEqual({ name: "User 1" })
  })

  test("비동기 loader는 Pending에서 시작한다", async () => {
    const route = makeRoute("/users/$userId", ({ params }: any) =>
      Effect.delay(Effect.succeed({ name: "User " + params.userId }), Duration.millis(20))
    )
    const sig = executeLoader(makeMatch(route, { userId: "1" }))!
    expect(sig()._tag).toBe("Pending")

    await new Promise((r) => setTimeout(r, 50))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toEqual({ name: "User 1" })
  })

  test("loader 실패 시 Error 상태가 된다", () => {
    const route = makeRoute("/fail", () =>
      Effect.fail(new Error("load failed"))
    )
    const sig = executeLoader(makeMatch(route, {}))!
    expect(sig()._tag).toBe("Error")
    expect((sig() as any).error.message).toBe("load failed")
  })
})

describe("getLoaderSignal", () => {
  test("loader가 없는 라우트는 success(undefined)를 반환한다", () => {
    const route = makeRoute("/")
    const sig = getLoaderSignal(makeMatch(route, {}))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toBeUndefined()
  })

  test("loader가 있는 라우트는 loader 결과를 반환한다", () => {
    const route = makeRoute("/data", () => Effect.succeed(42))
    const sig = getLoaderSignal(makeMatch(route, {}))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toBe(42)
  })
})
