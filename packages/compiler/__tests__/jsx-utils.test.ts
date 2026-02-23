import { describe, test, expect } from "bun:test"
import ts from "typescript"
import {
  isComponent,
  isEventHandler,
  isReactiveExpression,
  isControlFlow,
  generateVarName,
} from "../src/jsx-utils.ts"

describe("isComponent", () => {
  test("대문자로 시작하면 컴포넌트이다", () => {
    expect(isComponent("Counter")).toBe(true)
    expect(isComponent("MyComponent")).toBe(true)
    expect(isComponent("Show")).toBe(true)
    expect(isComponent("A")).toBe(true)
  })

  test("소문자로 시작하면 HTML 요소이다", () => {
    expect(isComponent("div")).toBe(false)
    expect(isComponent("span")).toBe(false)
    expect(isComponent("input")).toBe(false)
    expect(isComponent("h1")).toBe(false)
  })
})

describe("isEventHandler", () => {
  test("on으로 시작하는 속성은 이벤트 핸들러이다", () => {
    expect(isEventHandler("onClick")).toBe(true)
    expect(isEventHandler("onInput")).toBe(true)
    expect(isEventHandler("onChange")).toBe(true)
    expect(isEventHandler("onMouseDown")).toBe(true)
  })

  test("on으로 시작하지 않으면 이벤트 핸들러가 아니다", () => {
    expect(isEventHandler("class")).toBe(false)
    expect(isEventHandler("id")).toBe(false)
    expect(isEventHandler("style")).toBe(false)
    expect(isEventHandler("only")).toBe(false)
  })
})

describe("isReactiveExpression", () => {
  function parseExpr(code: string): ts.Expression {
    const src = ts.createSourceFile("test.ts", code, ts.ScriptTarget.Latest, true)
    const stmt = src.statements[0] as ts.ExpressionStatement
    return stmt.expression
  }

  test("CallExpression을 포함하면 반응적이다", () => {
    expect(isReactiveExpression(parseExpr("count()"))).toBe(true)
    expect(isReactiveExpression(parseExpr("getName()"))).toBe(true)
  })

  test("중첩된 CallExpression도 반응적이다", () => {
    expect(isReactiveExpression(parseExpr("`hello ${name()}`"))).toBe(true)
    expect(isReactiveExpression(parseExpr("a + count()"))).toBe(true)
  })

  test("CallExpression이 없으면 정적이다", () => {
    expect(isReactiveExpression(parseExpr('"hello"'))).toBe(false)
    expect(isReactiveExpression(parseExpr("42"))).toBe(false)
    expect(isReactiveExpression(parseExpr("x + y"))).toBe(false)
  })

  test("ArrowFunction은 반응적이다 (함수를 넘기는 패턴)", () => {
    expect(isReactiveExpression(parseExpr("() => count()"))).toBe(true)
  })
})

describe("isControlFlow", () => {
  test("Show는 제어흐름 컴포넌트이다", () => {
    expect(isControlFlow("Show")).toBe(true)
  })

  test("For는 제어흐름 컴포넌트이다", () => {
    expect(isControlFlow("For")).toBe(true)
  })

  test("일반 컴포넌트는 제어흐름이 아니다", () => {
    expect(isControlFlow("Counter")).toBe(false)
    expect(isControlFlow("MyComponent")).toBe(false)
  })

  test("HTML 요소는 제어흐름이 아니다", () => {
    expect(isControlFlow("div")).toBe(false)
    expect(isControlFlow("span")).toBe(false)
  })
})

describe("generateVarName", () => {
  test("고유한 변수명을 생성한다", () => {
    const name1 = generateVarName("el")
    const name2 = generateVarName("el")
    expect(name1).not.toBe(name2)
    expect(name1.startsWith("_el")).toBe(true)
    expect(name2.startsWith("_el")).toBe(true)
  })

  test("다른 prefix로 다른 이름을 생성한다", () => {
    const el = generateVarName("el")
    const text = generateVarName("text")
    expect(el.startsWith("_el")).toBe(true)
    expect(text.startsWith("_text")).toBe(true)
  })
})
