import { describe, test, expect } from "bun:test"
import ts from "typescript"
import {
  createElementStmt,
  setAttributeStmt,
  reactiveAttributeStmt,
  appendChildStmt,
  staticTextStmt,
  reactiveTextStmt,
  eventListenerStmt,
  setRefStmt,
  showCallExpr,
  forCallExpr,
  wrapIIFE,
  printNode,
} from "../src/codegen.ts"

// Helper to convert a TS node to string for testing
function toCode(node: ts.Node): string {
  return printNode(node)
}

describe("createElementStmt", () => {
  test("createElement 구문을 생성한다", () => {
    const stmt = createElementStmt("_el0", "div")
    expect(toCode(stmt)).toBe('const _el0 = document.createElement("div");')
  })

  test("다른 태그명으로 생성한다", () => {
    const stmt = createElementStmt("_el1", "span")
    expect(toCode(stmt)).toBe('const _el1 = document.createElement("span");')
  })
})

describe("setAttributeStmt", () => {
  test("정적 속성을 설정한다", () => {
    const value = ts.factory.createStringLiteral("test")
    const stmt = setAttributeStmt("_el0", "class", value)
    expect(toCode(stmt)).toBe('_el0.setAttribute("class", "test");')
  })
})

describe("reactiveAttributeStmt", () => {
  test("반응적 속성을 effect로 감싼다", () => {
    const expr = ts.factory.createCallExpression(
      ts.factory.createIdentifier("cls"),
      undefined,
      []
    )
    const stmt = reactiveAttributeStmt("_el0", "class", expr)
    const code = toCode(stmt)
    expect(code).toContain("effect")
    expect(code).toContain("setAttribute")
    expect(code).toContain('"class"')
  })
})

describe("appendChildStmt", () => {
  test("appendChild 구문을 생성한다", () => {
    const stmt = appendChildStmt("_el0", "_el1")
    expect(toCode(stmt)).toBe("_el0.appendChild(_el1);")
  })
})

describe("staticTextStmt", () => {
  test("정적 텍스트 노드를 생성한다", () => {
    const stmt = staticTextStmt("_text0", "hello")
    expect(toCode(stmt)).toBe('const _text0 = document.createTextNode("hello");')
  })
})

describe("reactiveTextStmt", () => {
  test("반응적 텍스트 노드와 effect를 생성한다", () => {
    const expr = ts.factory.createCallExpression(
      ts.factory.createIdentifier("name"),
      undefined,
      []
    )
    const stmts = reactiveTextStmt("_text0", expr)
    expect(stmts.length).toBe(2) // createTextNode + effect
    const code0 = toCode(stmts[0]!)
    const code1 = toCode(stmts[1]!)
    expect(code0).toContain("createTextNode")
    expect(code1).toContain("effect")
    expect(code1).toContain("textContent")
  })
})

describe("eventListenerStmt", () => {
  test("addEventListener 구문을 생성한다", () => {
    const handler = ts.factory.createIdentifier("handleClick")
    const stmt = eventListenerStmt("_el0", "onClick", handler)
    expect(toCode(stmt)).toBe('_el0.addEventListener("click", handleClick);')
  })

  test("onInput 이벤트를 처리한다", () => {
    const handler = ts.factory.createIdentifier("handleInput")
    const stmt = eventListenerStmt("_el0", "onInput", handler)
    expect(toCode(stmt)).toBe('_el0.addEventListener("input", handleInput);')
  })
})

describe("setRefStmt", () => {
  test("ref.current에 요소를 할당한다", () => {
    const refExpr = ts.factory.createIdentifier("inputRef")
    const stmt = setRefStmt("_el0", refExpr)
    expect(toCode(stmt)).toBe("inputRef.current = _el0;")
  })
})

describe("showCallExpr", () => {
  test("_$show 호출 코드를 생성한다", () => {
    const condition = ts.factory.createArrowFunction(
      undefined, undefined, [], undefined,
      ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
      ts.factory.createCallExpression(ts.factory.createIdentifier("visible"), undefined, [])
    )
    const stmts = [createElementStmt("_el0", "span")]
    const expr = showCallExpr(condition, stmts, "_el0")
    const code = toCode(expr)
    expect(code).toContain("_$show")
    expect(code).toContain('document.createElement("span")')
    expect(code).toContain("return _el0;")
  })

  test("condition 표현식을 첫 번째 인자로 전달한다", () => {
    const condition = ts.factory.createArrowFunction(
      undefined, undefined, [], undefined,
      ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
      ts.factory.createTrue()
    )
    const expr = showCallExpr(condition, [], "_el0")
    const code = toCode(expr)
    expect(code).toContain("() => true")
  })
})

describe("forCallExpr", () => {
  test("_$for 호출 코드를 생성한다", () => {
    const eachExpr = ts.factory.createArrowFunction(
      undefined, undefined, [], undefined,
      ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
      ts.factory.createCallExpression(ts.factory.createIdentifier("items"), undefined, [])
    )
    const stmts = [createElementStmt("_el0", "li")]
    const expr = forCallExpr(eachExpr, ["item", "i"], stmts, "_el0")
    const code = toCode(expr)
    expect(code).toContain("_$for")
    expect(code).toContain("(item, i)")
    expect(code).toContain('document.createElement("li")')
    expect(code).toContain("return _el0;")
  })

  test("단일 파라미터만으로도 동작한다", () => {
    const eachExpr = ts.factory.createArrowFunction(
      undefined, undefined, [], undefined,
      ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
      ts.factory.createCallExpression(ts.factory.createIdentifier("items"), undefined, [])
    )
    const expr = forCallExpr(eachExpr, ["item"], [], "_el0")
    const code = toCode(expr)
    expect(code).toContain("item =>")
    expect(code).not.toContain("(item, i)")
  })
})

describe("wrapIIFE", () => {
  test("문장들을 IIFE로 감싼다", () => {
    const stmts = [createElementStmt("_el0", "div")]
    const iife = wrapIIFE(stmts, "_el0")
    const code = toCode(iife)
    expect(code).toContain("(() => {")
    expect(code).toContain('document.createElement("div")')
    expect(code).toContain("return _el0;")
    expect(code).toContain("})()")
  })
})
