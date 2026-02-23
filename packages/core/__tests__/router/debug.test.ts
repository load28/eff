import { beforeAll, afterAll, describe, test, expect } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

beforeAll(() => { GlobalRegistrator.register() })
afterAll(() => { GlobalRegistrator.unregister() })

import { signal, effect } from "../../src/signal.ts"
import { h, mount, Show } from "../../src/component.ts"
import { toSignal } from "../../src/effect-signal.ts"
import { Effect, Duration } from "effect"

describe("Debug: Show + toSignal (라우팅 없이)", () => {
  test("toSignal이 Pending→Success로 전이되면 Show가 토글된다", async () => {
    const container = document.createElement("div")
    document.body.appendChild(container)

    const data = toSignal(
      Effect.delay(Effect.succeed("hello"), Duration.millis(30))
    )

    mount(
      h("div", null,
        h("span", { id: "tag" }, () => data()._tag),
        Show({ when: () => data()._tag === "Success" },
          h("span", { id: "val" }, "visible!")
        ),
      ),
      container
    )

    console.log("[1] initial innerHTML:", container.innerHTML)
    expect(container.querySelector("#tag")!.textContent).toBe("Pending")
    expect(container.querySelector("#val")).toBeNull()

    await new Promise(r => setTimeout(r, 80))

    console.log("[2] after wait innerHTML:", container.innerHTML)
    expect(container.querySelector("#tag")!.textContent).toBe("Success")
    expect(container.querySelector("#val")).not.toBeNull()

    container.remove()
  })

  test("signal 직접 변경 시 Show가 false→true 토글된다", () => {
    const container = document.createElement("div")
    document.body.appendChild(container)

    const visible = signal(false)

    mount(
      h("div", null,
        Show({ when: () => visible() },
          h("span", { id: "content" }, "shown")
        ),
      ),
      container
    )

    console.log("[3] initial:", container.innerHTML)
    expect(container.querySelector("#content")).toBeNull()

    visible.set(true)

    console.log("[4] after set(true):", container.innerHTML)
    expect(container.querySelector("#content")).not.toBeNull()

    container.remove()
  })

  test("Outlet 없이 컴포넌트 내부에서 Show + toSignal", async () => {
    const container = document.createElement("div")
    document.body.appendChild(container)

    // 컴포넌트 내부에서 toSignal 생성 시뮬레이션
    function MyComp() {
      const data = toSignal(
        Effect.delay(Effect.succeed("data!"), Duration.millis(30))
      )
      return h("div", null,
        h("span", { id: "s" }, () => data()._tag),
        Show({ when: () => data()._tag === "Success" },
          h("span", { id: "v" }, "ok")
        ),
      )
    }

    mount(MyComp(), container)

    console.log("[5] initial:", container.innerHTML)
    expect(container.querySelector("#s")!.textContent).toBe("Pending")

    await new Promise(r => setTimeout(r, 80))

    console.log("[6] after wait:", container.innerHTML)
    expect(container.querySelector("#s")!.textContent).toBe("Success")
    expect(container.querySelector("#v")).not.toBeNull()

    container.remove()
  })

  test("effect 내부에서 Show를 렌더링하면 반응성이 유지되는가", async () => {
    const container = document.createElement("div")
    document.body.appendChild(container)

    const data = toSignal(
      Effect.delay(Effect.succeed("test"), Duration.millis(30))
    )

    // Outlet처럼 effect 내부에서 렌더링하는 패턴 시뮬레이션
    const wrapper = document.createElement("div")
    container.appendChild(wrapper)

    let renderCount = 0

    // 초기 렌더
    const vnode = h("div", null,
      h("span", { id: "t" }, () => data()._tag),
      Show({ when: () => data()._tag === "Success" },
        h("span", { id: "w" }, "works")
      ),
    )

    // effect 내부에서 렌더링 (Outlet이 하는 것처럼)
    const trigger = signal(0)
    effect(() => {
      const _v = trigger() // trigger를 읽어서 의존성 추가
      renderCount++
    })

    // 직접 mount
    mount(vnode, wrapper)

    console.log("[7] initial:", wrapper.innerHTML)

    await new Promise(r => setTimeout(r, 80))

    console.log("[8] after wait:", wrapper.innerHTML)
    console.log("[8] #w found:", wrapper.querySelector("#w") !== null)
    expect(wrapper.querySelector("#t")!.textContent).toBe("Success")

    container.remove()
  })
})
