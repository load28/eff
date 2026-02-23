import { beforeAll, afterAll, describe, test, expect } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

beforeAll(() => { GlobalRegistrator.register() })
afterAll(() => { GlobalRegistrator.unregister() })

import { h, mount } from "../../src/component.ts"
import { Effect } from "effect"
import {
  createRoute,
  createRouter,
  Router,
  Outlet,
  Link,
  buildPath,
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

describe("buildPath", () => {
  test("정적 경로는 그대로 반환한다", () => {
    expect(buildPath("/about", {})).toBe("/about")
  })

  test("파라미터를 치환한다", () => {
    expect(buildPath("/users/$userId", { userId: "42" })).toBe("/users/42")
  })

  test("여러 파라미터를 치환한다", () => {
    expect(
      buildPath("/users/$userId/posts/$postId", { userId: "1", postId: "5" })
    ).toBe("/users/1/posts/5")
  })

  test("누락된 파라미터는 에러를 발생시킨다", () => {
    expect(() => buildPath("/users/$userId", {})).toThrow()
  })
})

describe("createRoute", () => {
  test("경로를 컴파일하여 Route 객체를 생성한다", () => {
    const route = createRoute({
      path: "/users/$userId",
      component: (props) => h("div", null, `User: ${props.params.userId}`),
    })
    expect(route.path).toBe("/users/$userId")
    expect(route._paramNames).toEqual(["userId"])
    expect(route._pattern.test("/users/123")).toBe(true)
  })
})

describe("Router + Outlet", () => {
  test("초기 경로에 매칭되는 컴포넌트를 렌더링한다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home Page"),
    })

    const router = createRouter({ routes: [homeRoute], history })

    mount(
      h(Router, { router },
        h(Outlet, {})
      ),
      container
    )

    expect(container.textContent).toContain("Home Page")
    router.dispose()
    cleanup(container)
  })

  test("경로 변경 시 다른 컴포넌트를 렌더링한다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })
    const aboutRoute = createRoute({
      path: "/about",
      component: () => h("div", null, "About"),
    })

    const router = createRouter({
      routes: [homeRoute, aboutRoute],
      history,
    })

    mount(
      h(Router, { router }, h(Outlet, {})),
      container
    )

    expect(container.textContent).toContain("Home")

    router.navigate("/about")
    expect(container.textContent).toContain("About")
    expect(container.textContent).not.toContain("Home")

    router.dispose()
    cleanup(container)
  })

  test("파라미터가 컴포넌트에 전달된다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/users/42")

    const userRoute = createRoute({
      path: "/users/$userId",
      component: (props) =>
        h("div", null, `User: ${props.params.userId}`),
    })

    const router = createRouter({ routes: [userRoute], history })

    mount(
      h(Router, { router }, h(Outlet, {})),
      container
    )

    expect(container.textContent).toContain("User: 42")
    router.dispose()
    cleanup(container)
  })

  test("매칭되지 않는 경로는 아무것도 렌더링하지 않는다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/nonexistent")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })

    const router = createRouter({ routes: [homeRoute], history })

    mount(
      h(Router, { router }, h(Outlet, {})),
      container
    )

    // Only the router wrapper div, no route content
    expect(container.querySelector("[data-eff-router]")).not.toBeNull()
    expect(container.textContent).not.toContain("Home")

    router.dispose()
    cleanup(container)
  })

  test("여러 번 네비게이션할 수 있다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })
    const aboutRoute = createRoute({
      path: "/about",
      component: () => h("div", null, "About"),
    })
    const contactRoute = createRoute({
      path: "/contact",
      component: () => h("div", null, "Contact"),
    })

    const router = createRouter({
      routes: [homeRoute, aboutRoute, contactRoute],
      history,
    })

    mount(h(Router, { router }, h(Outlet, {})), container)

    expect(container.textContent).toContain("Home")

    router.navigate("/about")
    expect(container.textContent).toContain("About")

    router.navigate("/contact")
    expect(container.textContent).toContain("Contact")
    expect(container.textContent).not.toContain("About")

    router.navigate("/")
    expect(container.textContent).toContain("Home")

    router.dispose()
    cleanup(container)
  })
})

describe("Link", () => {
  test("올바른 href를 가진 앵커 태그를 렌더링한다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })

    const router = createRouter({ routes: [homeRoute], history })

    mount(
      h(Router, { router },
        h(Link, { to: "/about" }, "Go to About")
      ),
      container
    )

    const link = container.querySelector("a")!
    expect(link.getAttribute("href")).toBe("/about")
    expect(link.textContent).toBe("Go to About")

    router.dispose()
    cleanup(container)
  })

  test("파라미터가 있는 Link의 href가 올바르다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })
    const router = createRouter({ routes: [homeRoute], history })

    mount(
      h(Router, { router },
        h(Link, { to: "/users/$userId", params: { userId: "7" } }, "User 7")
      ),
      container
    )

    const link = container.querySelector("a")!
    expect(link.getAttribute("href")).toBe("/users/7")

    router.dispose()
    cleanup(container)
  })

  test("Link 클릭 시 네비게이션한다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: () => h("div", null, "Home"),
    })
    const aboutRoute = createRoute({
      path: "/about",
      component: () => h("div", null, "About"),
    })

    const router = createRouter({
      routes: [homeRoute, aboutRoute],
      history,
    })

    mount(
      h(Router, { router },
        h(Link, { to: "/about" }, "Go"),
        h(Outlet, {})
      ),
      container
    )

    expect(container.textContent).toContain("Home")

    const link = container.querySelector("a")!
    link.click()

    expect(container.textContent).toContain("About")
    expect(history.getCurrentPath()).toBe("/about")

    router.dispose()
    cleanup(container)
  })
})

describe("Route Loader", () => {
  test("loader 결과가 컴포넌트에 전달된다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/users/1")

    const userRoute = createRoute({
      path: "/users/$userId",
      component: (props) => {
        const data = props.loaderData
        return h("div", null, () => {
          const result = data()
          return result._tag === "Success"
            ? (result as any).value.name
            : "Loading..."
        })
      },
      loader: ({ params }) =>
        Effect.succeed({ name: `User ${params.userId}` }),
    })

    const router = createRouter({ routes: [userRoute], history })

    mount(h(Router, { router }, h(Outlet, {})), container)

    expect(container.textContent).toContain("User 1")

    router.dispose()
    cleanup(container)
  })

  test("loader가 없는 라우트도 loaderData를 받는다", () => {
    const container = createTestContainer()
    const history = createMemoryHistory("/")

    const homeRoute = createRoute({
      path: "/",
      component: (props) => {
        const data = props.loaderData
        return h("div", null, () => `tag: ${data()._tag}`)
      },
    })

    const router = createRouter({ routes: [homeRoute], history })

    mount(h(Router, { router }, h(Outlet, {})), container)

    expect(container.textContent).toContain("tag: Success")

    router.dispose()
    cleanup(container)
  })
})
