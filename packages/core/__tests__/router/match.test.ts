import { describe, test, expect } from "bun:test"
import { compilePath, matchPath, findMatch } from "../../src/router/match.ts"

describe("compilePath", () => {
  test("정적 경로를 컴파일한다", () => {
    const { pattern, paramNames } = compilePath("/")
    expect(paramNames).toEqual([])
    expect(pattern.test("/")).toBe(true)
    expect(pattern.test("/other")).toBe(false)
  })

  test("파라미터가 있는 경로를 컴파일한다", () => {
    const { pattern, paramNames } = compilePath("/users/$userId")
    expect(paramNames).toEqual(["userId"])
    expect(pattern.test("/users/123")).toBe(true)
    expect(pattern.test("/users")).toBe(false)
  })

  test("여러 파라미터를 가진 경로를 컴파일한다", () => {
    const { pattern, paramNames } = compilePath("/users/$userId/posts/$postId")
    expect(paramNames).toEqual(["userId", "postId"])
    expect(pattern.test("/users/1/posts/42")).toBe(true)
    expect(pattern.test("/users/1")).toBe(false)
  })

  test("후행 슬래시를 허용한다", () => {
    const { pattern } = compilePath("/about")
    expect(pattern.test("/about")).toBe(true)
    expect(pattern.test("/about/")).toBe(true)
  })
})

describe("matchPath", () => {
  test("정적 경로를 매칭한다", () => {
    const { pattern, paramNames } = compilePath("/about")
    const result = matchPath("/about", pattern, paramNames)
    expect(result).toEqual({})
  })

  test("파라미터를 추출한다", () => {
    const { pattern, paramNames } = compilePath("/users/$userId")
    const result = matchPath("/users/123", pattern, paramNames)
    expect(result).toEqual({ userId: "123" })
  })

  test("여러 파라미터를 추출한다", () => {
    const { pattern, paramNames } = compilePath("/users/$userId/posts/$postId")
    const result = matchPath("/users/1/posts/42", pattern, paramNames)
    expect(result).toEqual({ userId: "1", postId: "42" })
  })

  test("매칭 실패 시 null을 반환한다", () => {
    const { pattern, paramNames } = compilePath("/users/$userId")
    const result = matchPath("/posts/1", pattern, paramNames)
    expect(result).toBeNull()
  })

  test("URL 인코딩된 파라미터를 디코딩한다", () => {
    const { pattern, paramNames } = compilePath("/search/$query")
    const result = matchPath("/search/hello%20world", pattern, paramNames)
    expect(result).toEqual({ query: "hello world" })
  })
})

describe("findMatch", () => {
  function makeRoute(path: string) {
    const { pattern, paramNames } = compilePath(path)
    return { path, component: (() => ({})) as any, _pattern: pattern, _paramNames: paramNames }
  }

  test("일치하는 첫 번째 라우트를 반환한다", () => {
    const routes = [makeRoute("/"), makeRoute("/users/$userId")]
    const match = findMatch(routes as any, "/users/42")
    expect(match).not.toBeNull()
    expect(match!.params).toEqual({ userId: "42" })
    expect(match!.route.path).toBe("/users/$userId")
  })

  test("일치하는 라우트가 없으면 null을 반환한다", () => {
    const routes = [makeRoute("/")]
    const match = findMatch(routes as any, "/nonexistent")
    expect(match).toBeNull()
  })

  test("순서대로 매칭한다 (첫 번째 우선)", () => {
    const routes = [makeRoute("/about"), makeRoute("/$slug")]
    const match = findMatch(routes as any, "/about")
    expect(match!.route.path).toBe("/about")
  })
})
