import { describe, test, expect } from "bun:test"
import { createMemoryHistory } from "../../src/router/history.ts"

describe("createMemoryHistory", () => {
  test("초기 경로를 반환한다", () => {
    const history = createMemoryHistory("/")
    expect(history.getCurrentPath()).toBe("/")
  })

  test("커스텀 초기 경로를 설정할 수 있다", () => {
    const history = createMemoryHistory("/about")
    expect(history.getCurrentPath()).toBe("/about")
  })

  test("push로 경로를 변경한다", () => {
    const history = createMemoryHistory("/")
    history.push("/about")
    expect(history.getCurrentPath()).toBe("/about")
  })

  test("replace로 경로를 교체한다", () => {
    const history = createMemoryHistory("/")
    history.replace("/about")
    expect(history.getCurrentPath()).toBe("/about")
  })

  test("push 시 listener가 호출된다", () => {
    const history = createMemoryHistory("/")
    const paths: string[] = []
    history.listen((path) => paths.push(path))

    history.push("/about")
    history.push("/contact")

    expect(paths).toEqual(["/about", "/contact"])
  })

  test("replace 시 listener가 호출된다", () => {
    const history = createMemoryHistory("/")
    const paths: string[] = []
    history.listen((path) => paths.push(path))

    history.replace("/new")
    expect(paths).toEqual(["/new"])
  })

  test("listener를 해제할 수 있다", () => {
    const history = createMemoryHistory("/")
    const paths: string[] = []
    const unlisten = history.listen((path) => paths.push(path))

    history.push("/about")
    unlisten()
    history.push("/contact")

    expect(paths).toEqual(["/about"])
  })

  test("여러 listener를 등록할 수 있다", () => {
    const history = createMemoryHistory("/")
    const paths1: string[] = []
    const paths2: string[] = []
    history.listen((path) => paths1.push(path))
    history.listen((path) => paths2.push(path))

    history.push("/about")

    expect(paths1).toEqual(["/about"])
    expect(paths2).toEqual(["/about"])
  })
})
