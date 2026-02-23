import { describe, test, expect } from "bun:test"
import { Effect, Layer, Context, pipe, Duration } from "effect"
import { effect } from "../src/signal.ts"
import { toSignal, Result } from "../src/effect-signal.ts"

// --- Test Services ---
const ApiClient = Context.GenericTag<{
  fetchUser: (id: string) => Effect.Effect<{ name: string }, ApiError>
}>("ApiClient")

class ApiError {
  readonly _tag = "ApiError"
  constructor(readonly message: string) {}
}

describe("Result", () => {
  test("Result.pending() 상태를 생성한다", () => {
    const r = Result.pending<string, never>()
    expect(r._tag).toBe("Pending")
  })

  test("Result.success() 상태를 생성한다", () => {
    const r = Result.success("hello")
    expect(r._tag).toBe("Success")
    expect(r.value).toBe("hello")
  })

  test("Result.error() 상태를 생성한다", () => {
    const r = Result.error(new ApiError("fail"))
    expect(r._tag).toBe("Error")
    expect(r.error.message).toBe("fail")
  })
})

describe("toSignal", () => {
  test("동기 Effect는 즉시 Signal로 변환된다", () => {
    const sig = toSignal(Effect.succeed(42))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toBe(42)
  })

  test("비동기 Effect는 Pending → Success로 전이한다", async () => {
    const eff = Effect.delay(Effect.succeed(42), Duration.millis(20))
    const sig = toSignal(eff)

    expect(sig()._tag).toBe("Pending")

    await new Promise(r => setTimeout(r, 50))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toBe(42)
  })

  test("Effect 실패 시 Error 상태가 된다", () => {
    const sig = toSignal(Effect.fail(new ApiError("network error")))
    expect(sig()._tag).toBe("Error")
    expect((sig() as any).error.message).toBe("network error")
  })

  test("비동기 Effect 실패 시 Pending → Error로 전이한다", async () => {
    const eff = Effect.delay(Effect.fail(new ApiError("timeout")), Duration.millis(20))
    const sig = toSignal(eff)

    expect(sig()._tag).toBe("Pending")

    await new Promise(r => setTimeout(r, 50))
    expect(sig()._tag).toBe("Error")
    expect((sig() as any).error.message).toBe("timeout")
  })

  test("초기값을 제공할 수 있다", async () => {
    const eff = Effect.delay(Effect.succeed(42), Duration.millis(20))
    const sig = toSignal(eff, { initial: 0 })

    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toBe(0)

    await new Promise(r => setTimeout(r, 50))
    expect((sig() as any).value).toBe(42)
  })

  test("toSignal의 결과는 반응적이다", async () => {
    const eff = Effect.delay(Effect.succeed("hello"), Duration.millis(20))
    const sig = toSignal(eff)
    const tags: string[] = []

    effect(() => {
      tags.push(sig()._tag)
    })

    expect(tags).toEqual(["Pending"])

    await new Promise(r => setTimeout(r, 50))
    expect(tags).toEqual(["Pending", "Success"])
  })

  test("Layer를 provide하여 의존성을 주입할 수 있다", async () => {
    const eff = pipe(
      ApiClient,
      Effect.flatMap(client => client.fetchUser("1"))
    )

    const TestApiLayer = Layer.succeed(ApiClient, {
      fetchUser: (_id: string) => Effect.succeed({ name: "Test User" }),
    })

    const sig = toSignal(eff, { layer: TestApiLayer })

    await new Promise(r => setTimeout(r, 10))
    expect(sig()._tag).toBe("Success")
    expect((sig() as any).value).toEqual({ name: "Test User" })
  })
})
