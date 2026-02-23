// eff Compiler - Core AST Transformer
// Transforms JSX into direct DOM operations

import ts from "typescript"
import {
  isComponent,
  isEventHandler,
  isReactiveExpression,
  generateVarName,
  resetCounter,
} from "./jsx-utils.ts"
import {
  createElementStmt,
  setAttributeStmt,
  reactiveAttributeStmt,
  appendChildStmt,
  staticTextStmt,
  reactiveTextStmt,
  eventListenerStmt,
  setRefStmt,
  wrapIIFE,
} from "./codegen.ts"

const f = ts.factory

// --- Public API ---

export function transform(source: string, fileName = "input.tsx"): string {
  resetCounter()

  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )

  const result = ts.transform(sourceFile, [effTransformer])
  const transformedFile = result.transformed[0]!

  const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed })
  const output = printer.printFile(transformedFile)

  result.dispose()
  return output
}

export function effTransformer(
  context: ts.TransformationContext
): ts.Transformer<ts.SourceFile> {
  return (sourceFile) => {
    function visitor(node: ts.Node): ts.Node {
      // JSX Element: <div ...>...</div>
      if (ts.isJsxElement(node)) {
        return transformJsxElement(node)
      }

      // JSX Self-Closing: <input ... />
      if (ts.isJsxSelfClosingElement(node)) {
        return transformJsxSelfClosing(node)
      }

      return ts.visitEachChild(node, visitor, context)
    }

    return ts.visitEachChild(sourceFile, visitor, context)
  }
}

// --- JSX Element Transform ---

function transformJsxElement(node: ts.JsxElement): ts.Expression {
  const tagName = node.openingElement.tagName.getText()
  const attributes = node.openingElement.attributes
  const children = node.children

  if (isComponent(tagName)) {
    return transformComponentCall(tagName, attributes, children)
  }

  return transformHtmlElement(tagName, attributes, children)
}

function transformJsxSelfClosing(node: ts.JsxSelfClosingElement): ts.Expression {
  const tagName = node.tagName.getText()
  const attributes = node.attributes

  if (isComponent(tagName)) {
    return transformComponentCall(tagName, attributes, [])
  }

  return transformHtmlElement(tagName, attributes, [])
}

// --- HTML Element ---

function transformHtmlElement(
  tagName: string,
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  const elVar = generateVarName("el")
  const statements: ts.Statement[] = []

  // const _el = document.createElement("tag")
  statements.push(createElementStmt(elVar, tagName))

  // Process attributes
  for (const attr of attributes.properties) {
    if (ts.isJsxAttribute(attr)) {
      processAttribute(elVar, attr, statements)
    }
  }

  // Process children
  for (const child of children) {
    processChild(elVar, child, statements)
  }

  return wrapIIFE(statements, elVar)
}

// --- Attribute Processing ---

function processAttribute(
  elVar: string,
  attr: ts.JsxAttribute,
  statements: ts.Statement[]
): void {
  const name = attr.name.getText()
  const initializer = attr.initializer

  // ref={refVar}
  if (name === "ref") {
    if (initializer && ts.isJsxExpression(initializer) && initializer.expression) {
      statements.push(setRefStmt(elVar, initializer.expression))
    }
    return
  }

  // onClick={handler}
  if (isEventHandler(name)) {
    if (initializer && ts.isJsxExpression(initializer) && initializer.expression) {
      statements.push(eventListenerStmt(elVar, name, initializer.expression))
    }
    return
  }

  // No initializer: boolean attribute like `disabled`
  if (!initializer) {
    statements.push(setAttributeStmt(elVar, name, f.createStringLiteral("")))
    return
  }

  // class="static"
  if (ts.isStringLiteral(initializer)) {
    statements.push(setAttributeStmt(elVar, name, f.createStringLiteral(initializer.text)))
    return
  }

  // class={expr}
  if (ts.isJsxExpression(initializer) && initializer.expression) {
    const expr = initializer.expression
    if (isReactiveExpression(expr)) {
      statements.push(reactiveAttributeStmt(elVar, name, expr))
    } else {
      statements.push(setAttributeStmt(elVar, name, expr))
    }
    return
  }
}

// --- Children Processing ---

function processChild(
  parentVar: string,
  child: ts.JsxChild,
  statements: ts.Statement[]
): void {
  // Static text: <div>hello</div>
  if (ts.isJsxText(child)) {
    const text = child.text.trim()
    if (text.length === 0) return

    const textVar = generateVarName("text")
    statements.push(staticTextStmt(textVar, text))
    statements.push(appendChildStmt(parentVar, textVar))
    return
  }

  // JSX Expression: <div>{expr}</div>
  if (ts.isJsxExpression(child) && child.expression) {
    const expr = child.expression
    if (isReactiveExpression(expr)) {
      // Reactive text
      const textVar = generateVarName("text")
      const reactiveStmts = reactiveTextStmt(textVar, expr)
      statements.push(...reactiveStmts)
      statements.push(appendChildStmt(parentVar, textVar))
    } else {
      // Static expression
      const textVar = generateVarName("text")
      statements.push(staticExprTextStmt(textVar, expr))
      statements.push(appendChildStmt(parentVar, textVar))
    }
    return
  }

  // Nested JSX element: <div><span>...</span></div>
  if (ts.isJsxElement(child)) {
    const childExpr = transformJsxElement(child)
    const childVar = generateVarName("child")
    statements.push(
      f.createVariableStatement(
        undefined,
        f.createVariableDeclarationList(
          [f.createVariableDeclaration(childVar, undefined, undefined, childExpr)],
          ts.NodeFlags.Const
        )
      )
    )
    statements.push(appendChildStmt(parentVar, childVar))
    return
  }

  // Self-closing JSX: <div><input /></div>
  if (ts.isJsxSelfClosingElement(child)) {
    const childExpr = transformJsxSelfClosing(child)
    const childVar = generateVarName("child")
    statements.push(
      f.createVariableStatement(
        undefined,
        f.createVariableDeclarationList(
          [f.createVariableDeclaration(childVar, undefined, undefined, childExpr)],
          ts.NodeFlags.Const
        )
      )
    )
    statements.push(appendChildStmt(parentVar, childVar))
    return
  }
}

// --- Component Call ---

function transformComponentCall(
  tagName: string,
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  const props: ts.ObjectLiteralElementLike[] = []

  // Props from attributes
  for (const attr of attributes.properties) {
    if (ts.isJsxAttribute(attr)) {
      const name = attr.name.getText()
      let value: ts.Expression

      if (!attr.initializer) {
        value = f.createTrue()
      } else if (ts.isStringLiteral(attr.initializer)) {
        value = f.createStringLiteral(attr.initializer.text)
      } else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
        value = attr.initializer.expression
      } else {
        continue
      }

      props.push(f.createPropertyAssignment(name, value))
    } else if (ts.isJsxSpreadAttribute(attr)) {
      props.push(f.createSpreadAssignment(attr.expression))
    }
  }

  // Children
  const filteredChildren = filterJsxChildren(children)
  if (filteredChildren.length > 0) {
    const childrenArray = filteredChildren.map((child) => {
      if (ts.isJsxElement(child)) {
        return transformJsxElement(child)
      }
      if (ts.isJsxSelfClosingElement(child)) {
        return transformJsxSelfClosing(child)
      }
      if (ts.isJsxExpression(child) && child.expression) {
        return child.expression
      }
      if (ts.isJsxText(child)) {
        return f.createStringLiteral(child.text.trim())
      }
      return f.createStringLiteral("")
    })

    props.push(
      f.createPropertyAssignment(
        "children",
        f.createArrayLiteralExpression(childrenArray)
      )
    )
  }

  return f.createCallExpression(
    f.createIdentifier(tagName),
    undefined,
    [f.createObjectLiteralExpression(props, props.length > 3)]
  )
}

// --- Helpers ---

function staticExprTextStmt(varName: string, expr: ts.Expression): ts.Statement {
  return f.createVariableStatement(
    undefined,
    f.createVariableDeclarationList(
      [
        f.createVariableDeclaration(
          varName,
          undefined,
          undefined,
          f.createCallExpression(
            f.createPropertyAccessExpression(
              f.createIdentifier("document"),
              "createTextNode"
            ),
            undefined,
            [
              f.createCallExpression(
                f.createIdentifier("String"),
                undefined,
                [expr]
              ),
            ]
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  )
}

function filterJsxChildren(
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.JsxChild[] {
  return Array.from(children).filter((child) => {
    if (ts.isJsxText(child)) {
      return child.text.trim().length > 0
    }
    return true
  })
}
