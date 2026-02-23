import { describe, test, expect } from "bun:test"
import { transform } from "../src/transformer.ts"

describe("transformer - 정적 HTML 요소", () => {
  test("단순 div를 direct DOM으로 변환한다", () => {
    const input = `const el = <div></div>`
    const output = transform(input)
    expect(output).toContain('document.createElement("div")')
    expect(output).not.toContain("h(")
  })

  test("정적 속성이 있는 요소를 변환한다", () => {
    const input = `const el = <div class="test" id="main"></div>`
    const output = transform(input)
    expect(output).toContain('document.createElement("div")')
    expect(output).toContain('setAttribute("class", "test")')
    expect(output).toContain('setAttribute("id", "main")')
  })

  test("정적 텍스트 자식을 변환한다", () => {
    const input = `const el = <div>hello</div>`
    const output = transform(input)
    expect(output).toContain('document.createElement("div")')
    expect(output).toContain('createTextNode("hello")')
    expect(output).toContain("appendChild")
  })

  test("셀프 클로징 요소를 변환한다", () => {
    const input = `const el = <input type="text" />`
    const output = transform(input)
    expect(output).toContain('document.createElement("input")')
    expect(output).toContain('setAttribute("type", "text")')
  })
})

describe("transformer - 중첩 요소", () => {
  test("중첩된 요소를 변환한다", () => {
    const input = `const el = <div><span>hello</span></div>`
    const output = transform(input)
    expect(output).toContain('document.createElement("div")')
    expect(output).toContain('document.createElement("span")')
    expect(output).toContain('createTextNode("hello")')
  })

  test("여러 자식 요소를 변환한다", () => {
    const input = `const el = <div><span>a</span><span>b</span></div>`
    const output = transform(input)
    const spanCount = (output.match(/createElement\("span"\)/g) || []).length
    expect(spanCount).toBe(2)
  })
})

describe("transformer - 반응적 표현식", () => {
  test("반응적 텍스트를 effect로 감싼다", () => {
    const input = `const el = <div>{count()}</div>`
    const output = transform(input)
    expect(output).toContain("effect")
    expect(output).toContain("textContent")
    expect(output).toContain("count()")
  })

  test("반응적 속성을 effect로 감싼다", () => {
    const input = `const el = <div class={cls()}></div>`
    const output = transform(input)
    expect(output).toContain("effect")
    expect(output).toContain('setAttribute("class"')
    expect(output).toContain("cls()")
  })

  test("정적 JSX 표현식은 그대로 처리한다", () => {
    const input = `const el = <div>{42}</div>`
    const output = transform(input)
    expect(output).not.toContain("effect")
    expect(output).toContain("42")
  })
})

describe("transformer - 이벤트 핸들러", () => {
  test("onClick을 addEventListener로 변환한다", () => {
    const input = `const el = <button onClick={handleClick}>click</button>`
    const output = transform(input)
    expect(output).toContain('addEventListener("click"')
    expect(output).toContain("handleClick")
  })

  test("인라인 핸들러를 변환한다", () => {
    const input = `const el = <button onClick={() => console.log("hi")}>click</button>`
    const output = transform(input)
    expect(output).toContain('addEventListener("click"')
  })
})

describe("transformer - 컴포넌트", () => {
  test("대문자 태그를 함수 호출로 변환한다", () => {
    const input = `const el = <Counter count={5} />`
    const output = transform(input)
    expect(output).toContain("Counter(")
    expect(output).toContain("count: 5")
    expect(output).not.toContain("createElement")
  })

  test("컴포넌트에 children을 전달한다", () => {
    const input = `const el = <Card><span>content</span></Card>`
    const output = transform(input)
    expect(output).toContain("Card(")
    expect(output).toContain("children")
  })
})

describe("transformer - ref", () => {
  test("ref 속성을 ref.current 할당으로 변환한다", () => {
    const input = `const el = <input ref={inputRef} type="text" />`
    const output = transform(input)
    expect(output).toContain("inputRef.current")
    expect(output).not.toContain('setAttribute("ref"')
  })
})

describe("transformer - Show 제어흐름", () => {
  test("Show를 _$show 호출로 변환한다", () => {
    const input = `const el = <Show when={() => visible()}><span>hello</span></Show>`
    const output = transform(input)
    expect(output).toContain("_$show")
    expect(output).toContain('document.createElement("span")')
    expect(output).toContain("return")
    expect(output).not.toContain("Show(")
  })

  test("Show의 when 조건을 그대로 전달한다", () => {
    const input = `const el = <Show when={() => count() > 0}><div>positive</div></Show>`
    const output = transform(input)
    expect(output).toContain("_$show")
    expect(output).toContain("count() > 0")
  })

  test("Show 내부 자식의 속성과 텍스트를 컴파일한다", () => {
    const input = `const el = <Show when={() => visible()}><span id="val">visible!</span></Show>`
    const output = transform(input)
    expect(output).toContain('document.createElement("span")')
    expect(output).toContain('setAttribute("id", "val")')
    expect(output).toContain('createTextNode("visible!")')
  })

  test("Show 사용시 import가 주입된다", () => {
    const input = `const el = <Show when={() => true}><div>hi</div></Show>`
    const output = transform(input)
    expect(output).toContain('import { _$show } from "eff"')
  })

  test("runtimeImportPath 옵션이 적용된다", () => {
    const input = `const el = <Show when={() => true}><div>hi</div></Show>`
    const output = transform(input, "input.tsx", { runtimeImportPath: "./runtime" })
    expect(output).toContain('import { _$show } from "./runtime"')
  })
})

describe("transformer - For 제어흐름", () => {
  test("For를 _$for 호출로 변환한다", () => {
    const input = `const el = <For each={() => items()}>{(item) => <li>{item}</li>}</For>`
    const output = transform(input)
    expect(output).toContain("_$for")
    expect(output).toContain('document.createElement("li")')
    expect(output).toContain("return")
    expect(output).not.toContain("For(")
  })

  test("For의 item과 index 파라미터를 전달한다", () => {
    const input = `const el = <For each={() => items()}>{(item, i) => <li>{item}</li>}</For>`
    const output = transform(input)
    expect(output).toContain("_$for")
    expect(output).toContain("(item, i)")
  })

  test("For 사용시 import가 주입된다", () => {
    const input = `const el = <For each={() => items()}>{(item) => <li>{item}</li>}</For>`
    const output = transform(input)
    expect(output).toContain('import { _$for } from "eff"')
  })

  test("Show와 For를 동시에 사용하면 둘 다 import된다", () => {
    const input = `
      const a = <Show when={() => true}><div>hi</div></Show>
      const b = <For each={() => items()}>{(item) => <li>{item}</li>}</For>
    `
    const output = transform(input)
    expect(output).toContain("_$show")
    expect(output).toContain("_$for")
    expect(output).toContain('import { _$show, _$for } from "eff"')
  })

  test("제어흐름 없으면 import가 주입되지 않는다", () => {
    const input = `const el = <div>hello</div>`
    const output = transform(input)
    expect(output).not.toContain("import")
  })
})

describe("transformer - IIFE 래핑", () => {
  test("JSX 요소가 IIFE로 래핑된다", () => {
    const input = `const el = <div>hello</div>`
    const output = transform(input)
    expect(output).toContain("(() => {")
    expect(output).toContain("})()")
    expect(output).toContain("return")
  })
})
