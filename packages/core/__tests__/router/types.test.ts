import { describe, test, expect } from "bun:test"
import type { PathParams, LinkProps } from "../../src/router/types.ts"

describe("PathParams 타입 추론", () => {
  test("정적 경로는 빈 객체 타입이다", () => {
    type Result = PathParams<"/">
    const params: Result = {}
    expect(params).toEqual({})
  })

  test("단일 파라미터를 추출한다", () => {
    type Result = PathParams<"/users/$userId">
    const params: Result = { userId: "123" }
    expect(params.userId).toBe("123")
  })

  test("여러 파라미터를 추출한다", () => {
    type Result = PathParams<"/users/$userId/posts/$postId">
    const params: Result = { userId: "1", postId: "2" }
    expect(params.userId).toBe("1")
    expect(params.postId).toBe("2")
  })

  test("LinkProps는 파라미터가 없으면 params를 요구하지 않는다", () => {
    const props: LinkProps<"/about"> = { to: "/about" }
    expect(props.to).toBe("/about")
  })

  test("LinkProps는 파라미터가 있으면 params를 요구한다", () => {
    const props: LinkProps<"/users/$userId"> = {
      to: "/users/$userId",
      params: { userId: "1" },
    }
    expect(props.params.userId).toBe("1")
  })
})
