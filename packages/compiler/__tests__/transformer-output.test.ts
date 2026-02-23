import { describe, test, expect } from "bun:test"
import { transform } from "../src/transformer.ts"

// 실제 출력물을 확인하는 스냅샷 스타일 테스트

describe("transformer output - 실제 출력 확인", () => {
  test("카운터 컴포넌트 패턴", () => {
    const input = `
const Counter = () => {
  const count = signal(0)
  return (
    <div>
      <span>{count()}</span>
      <button onClick={() => count.update(c => c + 1)}>+</button>
    </div>
  )
}
`
    const output = transform(input)
    console.log("=== Counter Component Output ===")
    console.log(output)
    console.log("================================")

    // 핵심 변환이 올바른지 확인
    expect(output).toContain('document.createElement("div")')
    expect(output).toContain('document.createElement("span")')
    expect(output).toContain('document.createElement("button")')
    expect(output).toContain("effect(() =>")
    expect(output).toContain("textContent")
    expect(output).toContain("count()")
    expect(output).toContain('addEventListener("click"')
    expect(output).toContain("count.update")
    expect(output).toContain('createTextNode("+")')
    expect(output).not.toContain("h(")
  })

  test("반응적 속성 + 정적 속성 혼합", () => {
    const input = `const el = <div class={cls()} id="main">text</div>`
    const output = transform(input)
    console.log("=== Mixed Attributes Output ===")
    console.log(output)
    console.log("================================")

    // class는 반응적, id는 정적
    expect(output).toContain("effect(() =>")
    expect(output).toContain('setAttribute("class"')
    expect(output).toContain('setAttribute("id", "main")')
  })

  test("컴포넌트 호출 패턴", () => {
    const input = `
const app = <Card title="hello">
  <span>content</span>
</Card>
`
    const output = transform(input)
    console.log("=== Component Call Output ===")
    console.log(output)
    console.log("================================")

    expect(output).toContain("Card({")
    expect(output).toContain('title: "hello"')
    expect(output).toContain("children:")
  })

  test("ref + 이벤트 핸들러 패턴", () => {
    const input = `const el = <input ref={inputRef} type="text" onInput={handleInput} />`
    const output = transform(input)
    console.log("=== Ref + Event Output ===")
    console.log(output)
    console.log("================================")

    expect(output).toContain("inputRef.current")
    expect(output).toContain('setAttribute("type", "text")')
    expect(output).toContain('addEventListener("input", handleInput)')
  })
})
