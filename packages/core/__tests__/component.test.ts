import { beforeAll, afterAll, describe, test, expect } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

beforeAll(() => { GlobalRegistrator.register() })
afterAll(() => { GlobalRegistrator.unregister() })
import { signal, computed, effect } from "../src/signal.ts"
import {
  h,
  component,
  mount,
  Show,
  For,
  type VNode,
} from "../src/component.ts"
import { ref } from "../src/ref.ts"

// --- 테스트 유틸: 간단한 DOM 시뮬레이션 ---
function createTestContainer(): HTMLElement {
  const el = document.createElement("div")
  document.body.appendChild(el)
  return el
}

function cleanup(container: HTMLElement) {
  container.remove()
}

describe("h (createElement)", () => {
  test("기본 HTML 요소 VNode를 생성한다", () => {
    const vnode = h("div", { class: "test" }, "hello")
    expect(vnode.tag).toBe("div")
    expect(vnode.props.class).toBe("test")
    expect(vnode.children).toEqual(["hello"])
  })

  test("children을 여러 개 전달할 수 있다", () => {
    const vnode = h("div", null, "a", "b", "c")
    expect(vnode.children).toEqual(["a", "b", "c"])
  })

  test("중첩된 VNode를 생성한다", () => {
    const vnode = h("div", null,
      h("span", null, "child")
    )
    expect(vnode.children.length).toBe(1)
    expect((vnode.children[0] as VNode).tag).toBe("span")
  })
})

describe("mount + DOM 렌더링", () => {
  test("기본 요소를 DOM에 마운트한다", () => {
    const container = createTestContainer()
    mount(h("div", { class: "test" }, "hello"), container)

    expect(container.innerHTML).toBe('<div class="test">hello</div>')
    cleanup(container)
  })

  test("중첩된 요소를 렌더링한다", () => {
    const container = createTestContainer()
    mount(
      h("div", null,
        h("span", null, "a"),
        h("span", null, "b")
      ),
      container
    )

    expect(container.innerHTML).toBe("<div><span>a</span><span>b</span></div>")
    cleanup(container)
  })

  test("Signal이 바인딩된 텍스트는 반응적으로 업데이트된다", () => {
    const container = createTestContainer()
    const name = signal("world")

    mount(h("div", null, () => name()), container)
    expect(container.innerHTML).toBe("<div>world</div>")

    name.set("eff")
    expect(container.innerHTML).toBe("<div>eff</div>")
    cleanup(container)
  })

  test("Signal이 바인딩된 속성은 반응적으로 업데이트된다", () => {
    const container = createTestContainer()
    const cls = signal("a")

    mount(h("div", { class: () => cls() }, "text"), container)
    expect(container.innerHTML).toBe('<div class="a">text</div>')

    cls.set("b")
    expect(container.innerHTML).toBe('<div class="b">text</div>')
    cleanup(container)
  })

  test("이벤트 핸들러를 바인딩할 수 있다", () => {
    const container = createTestContainer()
    let clicked = false

    mount(h("button", { onClick: () => { clicked = true } }, "click"), container)
    const btn = container.querySelector("button")!
    btn.click()

    expect(clicked).toBe(true)
    cleanup(container)
  })
})

describe("component", () => {
  test("함수형 컴포넌트를 정의하고 렌더링한다", () => {
    const container = createTestContainer()

    const Greeting = component((props: { name: string }) => {
      return h("span", null, `Hello ${props.name}`)
    })

    mount(h(Greeting, { name: "eff" }), container)
    expect(container.innerHTML).toBe("<span>Hello eff</span>")
    cleanup(container)
  })

  test("컴포넌트 안에서 Signal을 사용할 수 있다", () => {
    const container = createTestContainer()

    const Counter = component(() => {
      const count = signal(0)
      return h("div", null,
        h("span", null, () => String(count())),
        h("button", { onClick: () => count.update(c => c + 1) }, "+")
      )
    })

    mount(h(Counter, {}), container)
    expect(container.querySelector("span")!.textContent).toBe("0")

    container.querySelector("button")!.click()
    expect(container.querySelector("span")!.textContent).toBe("1")
    cleanup(container)
  })

  test("children을 전달할 수 있다", () => {
    const container = createTestContainer()

    const Card = component((props: { children: VNode[] }) => {
      return h("div", { class: "card" }, ...props.children)
    })

    mount(
      h(Card, {},
        h("span", null, "content")
      ),
      container
    )
    expect(container.innerHTML).toBe('<div class="card"><span>content</span></div>')
    cleanup(container)
  })
})

describe("Show", () => {
  test("조건이 true일 때 children을 렌더링한다", () => {
    const container = createTestContainer()
    const visible = signal(true)

    mount(
      h("div", null,
        Show({ when: () => visible() },
          h("span", null, "visible")
        )
      ),
      container
    )

    expect(container.querySelector("span")!.textContent).toBe("visible")
    cleanup(container)
  })

  test("조건이 false일 때 children을 렌더링하지 않는다", () => {
    const container = createTestContainer()
    const visible = signal(false)

    mount(
      h("div", null,
        Show({ when: () => visible() },
          h("span", null, "visible")
        )
      ),
      container
    )

    expect(container.querySelector("span")).toBeNull()
    cleanup(container)
  })

  test("조건이 변경되면 반응적으로 토글된다", () => {
    const container = createTestContainer()
    const visible = signal(true)

    mount(
      h("div", null,
        Show({ when: () => visible() },
          h("span", null, "visible")
        )
      ),
      container
    )

    expect(container.querySelector("span")).not.toBeNull()
    visible.set(false)
    expect(container.querySelector("span")).toBeNull()
    visible.set(true)
    expect(container.querySelector("span")).not.toBeNull()
    cleanup(container)
  })
})

describe("For", () => {
  test("배열의 각 항목을 렌더링한다", () => {
    const container = createTestContainer()
    const items = signal(["a", "b", "c"])

    mount(
      h("ul", null,
        For({ each: () => items() }, (item) =>
          h("li", null, item)
        )
      ),
      container
    )

    expect(container.querySelectorAll("li").length).toBe(3)
    expect(container.querySelectorAll("li")[0]!.textContent).toBe("a")
    expect(container.querySelectorAll("li")[2]!.textContent).toBe("c")
    cleanup(container)
  })

  test("배열이 변경되면 반응적으로 업데이트된다", () => {
    const container = createTestContainer()
    const items = signal(["a", "b"])

    mount(
      h("ul", null,
        For({ each: () => items() }, (item) =>
          h("li", null, item)
        )
      ),
      container
    )

    expect(container.querySelectorAll("li").length).toBe(2)
    items.set(["a", "b", "c", "d"])
    expect(container.querySelectorAll("li").length).toBe(4)
    cleanup(container)
  })
})

describe("ref", () => {
  test("DOM 요소에 대한 참조를 얻을 수 있다", () => {
    const container = createTestContainer()
    const inputRef = ref<HTMLInputElement>()

    mount(h("input", { ref: inputRef, type: "text" }), container)
    expect(inputRef.current).toBeInstanceOf(HTMLInputElement)
    expect(inputRef.current!.type).toBe("text")
    cleanup(container)
  })
})
