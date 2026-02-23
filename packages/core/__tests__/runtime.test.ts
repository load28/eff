import { beforeAll, afterAll, describe, test, expect } from "bun:test"
import { GlobalRegistrator } from "@happy-dom/global-registrator"

beforeAll(() => { GlobalRegistrator.register() })
afterAll(() => { GlobalRegistrator.unregister() })

import { signal, effect } from "../src/signal.ts"
import { _$show, _$for, _$insert, mountDom } from "../src/runtime.ts"

describe("_$show", () => {
  test("조건이 true일 때 content를 렌더링한다", () => {
    const container = document.createElement("div")
    const fragment = _$show(
      () => true,
      () => {
        const el = document.createElement("span")
        el.textContent = "hello"
        return el
      }
    )
    container.appendChild(fragment)
    expect(container.querySelector("span")!.textContent).toBe("hello")
  })

  test("조건이 false일 때 content를 렌더링하지 않는다", () => {
    const container = document.createElement("div")
    const fragment = _$show(
      () => false,
      () => document.createElement("span")
    )
    container.appendChild(fragment)
    expect(container.querySelector("span")).toBeNull()
  })

  test("조건이 false→true로 변경되면 content가 나타난다", () => {
    const visible = signal(false)
    const container = document.createElement("div")
    const fragment = _$show(
      () => visible(),
      () => {
        const el = document.createElement("span")
        el.textContent = "shown"
        return el
      }
    )
    container.appendChild(fragment)
    expect(container.querySelector("span")).toBeNull()

    visible.set(true)
    expect(container.querySelector("span")!.textContent).toBe("shown")
  })

  test("조건이 true→false로 변경되면 content가 사라진다", () => {
    const visible = signal(true)
    const container = document.createElement("div")
    const fragment = _$show(
      () => visible(),
      () => {
        const el = document.createElement("span")
        el.textContent = "shown"
        return el
      }
    )
    container.appendChild(fragment)
    expect(container.querySelector("span")).not.toBeNull()

    visible.set(false)
    expect(container.querySelector("span")).toBeNull()
  })

  test("여러 번 토글해도 정상 동작한다", () => {
    const visible = signal(false)
    const container = document.createElement("div")
    const fragment = _$show(
      () => visible(),
      () => {
        const el = document.createElement("span")
        el.textContent = "toggled"
        return el
      }
    )
    container.appendChild(fragment)

    visible.set(true)
    expect(container.querySelector("span")).not.toBeNull()
    visible.set(false)
    expect(container.querySelector("span")).toBeNull()
    visible.set(true)
    expect(container.querySelector("span")!.textContent).toBe("toggled")
  })
})

describe("_$for", () => {
  test("배열의 각 항목을 렌더링한다", () => {
    const container = document.createElement("ul")
    const fragment = _$for(
      () => ["a", "b", "c"],
      (item) => {
        const li = document.createElement("li")
        li.textContent = item
        return li
      }
    )
    container.appendChild(fragment)
    expect(container.querySelectorAll("li").length).toBe(3)
    expect(container.querySelectorAll("li")[0]!.textContent).toBe("a")
    expect(container.querySelectorAll("li")[2]!.textContent).toBe("c")
  })

  test("빈 배열은 아무것도 렌더링하지 않는다", () => {
    const container = document.createElement("ul")
    const fragment = _$for(
      () => [] as string[],
      (item) => {
        const li = document.createElement("li")
        li.textContent = item
        return li
      }
    )
    container.appendChild(fragment)
    expect(container.querySelectorAll("li").length).toBe(0)
  })

  test("배열이 변경되면 반응적으로 업데이트된다", () => {
    const items = signal(["a", "b"])
    const container = document.createElement("ul")
    const fragment = _$for(
      () => items(),
      (item) => {
        const li = document.createElement("li")
        li.textContent = item
        return li
      }
    )
    container.appendChild(fragment)
    expect(container.querySelectorAll("li").length).toBe(2)

    items.set(["x", "y", "z"])
    expect(container.querySelectorAll("li").length).toBe(3)
    expect(container.querySelectorAll("li")[0]!.textContent).toBe("x")
  })

  test("renderItem에 index를 전달한다", () => {
    const container = document.createElement("ul")
    const fragment = _$for(
      () => ["a", "b"],
      (item, i) => {
        const li = document.createElement("li")
        li.textContent = `${i}:${item}`
        return li
      }
    )
    container.appendChild(fragment)
    expect(container.querySelectorAll("li")[0]!.textContent).toBe("0:a")
    expect(container.querySelectorAll("li")[1]!.textContent).toBe("1:b")
  })

  test("배열이 비어지면 모든 항목이 제거된다", () => {
    const items = signal(["a", "b", "c"])
    const container = document.createElement("ul")
    const fragment = _$for(
      () => items(),
      (item) => {
        const li = document.createElement("li")
        li.textContent = item
        return li
      }
    )
    container.appendChild(fragment)
    expect(container.querySelectorAll("li").length).toBe(3)

    items.set([])
    expect(container.querySelectorAll("li").length).toBe(0)
  })
})

describe("_$insert", () => {
  test("Node를 삽입한다", () => {
    const parent = document.createElement("div")
    const child = document.createElement("span")
    _$insert(parent, child)
    expect(parent.querySelector("span")).not.toBeNull()
  })

  test("string을 텍스트 노드로 삽입한다", () => {
    const parent = document.createElement("div")
    _$insert(parent, "hello")
    expect(parent.textContent).toBe("hello")
  })

  test("function을 반응적 텍스트로 삽입한다", () => {
    const count = signal(0)
    const parent = document.createElement("div")
    _$insert(parent, () => count())
    expect(parent.textContent).toBe("0")

    count.set(42)
    expect(parent.textContent).toBe("42")
  })

  test("배열의 각 항목을 삽입한다", () => {
    const parent = document.createElement("div")
    const a = document.createElement("span")
    const b = document.createElement("span")
    _$insert(parent, [a, b])
    expect(parent.querySelectorAll("span").length).toBe(2)
  })

  test("null/undefined는 무시한다", () => {
    const parent = document.createElement("div")
    _$insert(parent, null)
    _$insert(parent, undefined)
    expect(parent.childNodes.length).toBe(0)
  })
})

describe("mountDom", () => {
  test("DOM 노드를 컨테이너에 마운트한다", () => {
    const container = document.createElement("div")
    const el = document.createElement("span")
    el.textContent = "mounted"
    mountDom(el, container)
    expect(container.querySelector("span")!.textContent).toBe("mounted")
  })
})
