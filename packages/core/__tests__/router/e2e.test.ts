import { beforeAll, afterAll, describe, test, expect } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

beforeAll(() => { GlobalRegistrator.register() })
afterAll(() => { GlobalRegistrator.unregister() })

import { signal, computed, effect } from "../../src/signal.ts"
import { h, component, mount, Show, For } from "../../src/component.ts"
import { toSignal, Result } from "../../src/effect-signal.ts"
import { Effect, Duration } from "effect"
import {
  createRoute,
  createRouter,
  Router,
  Outlet,
  Link,
} from "../../src/router/components.ts"
import { createMemoryHistory } from "../../src/router/history.ts"

function createTestContainer(): HTMLElement {
  const el = document.createElement("div")
  document.body.appendChild(el)
  return el
}

function cleanup(container: HTMLElement) {
  container.remove()
}

describe("E2E: 홈페이지 비동기 로딩", () => {
  test("홈에서 Effect.delay로 데이터를 로딩하면 Pending→Success 전이가 된다", async () => {
    const container = createTestContainer()

    const users = toSignal(
      Effect.delay(Effect.succeed(["Kim", "Lee"]), Duration.millis(50))
    )

    mount(
      h("div", null,
        Show({ when: () => users()._tag === "Pending" },
          h("p", { id: "loading" }, "로딩 중...")
        ),
        Show({ when: () => users()._tag === "Success" },
          h("p", { id: "loaded" }, "로딩 완료")
        ),
      ),
      container
    )

    expect(container.querySelector("#loading")).not.toBeNull()
    expect(container.querySelector("#loaded")).toBeNull()

    await new Promise(r => setTimeout(r, 100))

    expect(container.querySelector("#loading")).toBeNull()
    expect(container.querySelector("#loaded")).not.toBeNull()

    cleanup(container)
  })
})

describe("E2E: 라우팅 후 비동기 로딩", () => {
  test("라우트 전환 후 컴포넌트 내부 toSignal이 동작한다", async () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const HomePage = (_props: any) => h("div", { id: "home" }, "Home")

    const AsyncPage = (_props: any) => {
      const data = toSignal(
        Effect.delay(Effect.succeed("async-data"), Duration.millis(50))
      )
      return h("div", { id: "async-page" },
        h("span", { id: "status" }, () => data()._tag),
        Show({ when: () => data()._tag === "Success" },
          h("span", { id: "value" }, () =>
            data()._tag === "Success" ? (data() as any).value : ""
          ),
        ),
      )
    }

    const homeRoute = createRoute({
      path: "/",
      component: () => HomePage({}),
    })
    const asyncRoute = createRoute({
      path: "/async",
      component: () => AsyncPage({}),
    })

    const router = createRouter({
      routes: [homeRoute, asyncRoute],
      history,
    })

    mount(h(Router, { router }, h(Outlet, {})), container)

    // 홈 페이지 확인
    expect(container.querySelector("#home")).not.toBeNull()

    // /async로 네비게이션
    router.navigate("/async")

    // 비동기 페이지가 렌더링되는지 확인
    expect(container.querySelector("#async-page")).not.toBeNull()
    const statusEl = container.querySelector("#status")
    console.log("Status after navigate:", statusEl?.textContent)
    expect(statusEl).not.toBeNull()

    // Pending 상태 확인
    expect(statusEl!.textContent).toBe("Pending")

    // 비동기 완료 대기
    await new Promise(r => setTimeout(r, 100))

    console.log("Status after wait:", statusEl?.textContent)
    expect(statusEl!.textContent).toBe("Success")

    // 값 표시 확인
    const valueEl = container.querySelector("#value")
    console.log("Value element:", valueEl?.textContent)
    expect(valueEl).not.toBeNull()
    expect(valueEl!.textContent).toBe("async-data")

    router.dispose()
    cleanup(container)
  })

  test("라우트 loader의 비동기 데이터가 컴포넌트에 전달된다", async () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const HomePage = (_props: any) => h("div", { id: "home" }, "Home")

    const homeRoute = createRoute({
      path: "/",
      component: () => HomePage({}),
    })

    const userRoute = createRoute({
      path: "/users/$userId",
      component: (props) => {
        const data = props.loaderData
        return h("div", { id: "user-page" },
          h("span", { id: "loader-status" }, () => data()._tag),
          Show({ when: () => data()._tag === "Success" },
            h("span", { id: "loader-value" }, () => {
              const r = data()
              return r._tag === "Success" ? (r as any).value.name : ""
            }),
          ),
        )
      },
      loader: ({ params }) =>
        Effect.delay(
          Effect.succeed({ name: `User ${params.userId}` }),
          Duration.millis(50)
        ),
    })

    const router = createRouter({
      routes: [homeRoute, userRoute],
      history,
    })

    mount(h(Router, { router }, h(Outlet, {})), container)

    expect(container.querySelector("#home")).not.toBeNull()

    // /users/42로 네비게이션
    router.navigate("/users/42")

    expect(container.querySelector("#user-page")).not.toBeNull()

    const loaderStatus = container.querySelector("#loader-status")
    console.log("Loader status after navigate:", loaderStatus?.textContent)
    expect(loaderStatus).not.toBeNull()
    expect(loaderStatus!.textContent).toBe("Pending")

    // 비동기 완료 대기
    await new Promise(r => setTimeout(r, 100))

    console.log("Loader status after wait:", loaderStatus?.textContent)
    expect(loaderStatus!.textContent).toBe("Success")

    const loaderValue = container.querySelector("#loader-value")
    console.log("Loader value:", loaderValue?.textContent)
    expect(loaderValue).not.toBeNull()
    expect(loaderValue!.textContent).toBe("User 42")

    router.dispose()
    cleanup(container)
  })

  test("Link 클릭으로 라우트 전환 후 비동기 로딩이 동작한다", async () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const HomePage = (_props: any) =>
      h("div", { id: "home" }, "Home")

    const DataPage = (_props: any) => {
      const data = toSignal(
        Effect.delay(Effect.succeed("loaded-via-link"), Duration.millis(50))
      )
      return h("div", { id: "data-page" },
        h("span", { id: "data-status" }, () => data()._tag),
      )
    }

    const homeRoute = createRoute({
      path: "/",
      component: () => HomePage({}),
    })
    const dataRoute = createRoute({
      path: "/data",
      component: () => DataPage({}),
    })

    const router = createRouter({
      routes: [homeRoute, dataRoute],
      history,
    })

    mount(
      h(Router, { router },
        h(Link, { to: "/data" }, "Go Data"),
        h(Outlet, {}),
      ),
      container
    )

    expect(container.querySelector("#home")).not.toBeNull()

    // Link 클릭
    const link = container.querySelector("a")!
    link.click()

    expect(container.querySelector("#data-page")).not.toBeNull()
    const statusEl = container.querySelector("#data-status")
    console.log("Data status after link click:", statusEl?.textContent)
    expect(statusEl!.textContent).toBe("Pending")

    await new Promise(r => setTimeout(r, 100))
    console.log("Data status after wait:", statusEl?.textContent)
    expect(statusEl!.textContent).toBe("Success")

    router.dispose()
    cleanup(container)
  })
})
