// eff Compiler - Core AST Transformer
// Transforms JSX into direct DOM operations

import ts from "typescript"
import {
  isComponent,
  isControlFlow,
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
  showCallExpr,
  forCallExpr,
  wrapIIFE,
} from "./codegen.ts"

const f = ts.factory

// --- Runtime usage tracking ---

let _usesShow = false
let _usesFor = false

// --- Public API ---

export interface TransformOptions {
  readonly runtimeImportPath?: string
}

export function transform(
  source: string,
  fileName = "input.tsx",
  options?: TransformOptions
): string {
  resetCounter()
  _usesShow = false
  _usesFor = false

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
  let output = printer.printFile(transformedFile)

  // Inject runtime imports
  if (_usesShow || _usesFor) {
    const imports: string[] = []
    if (_usesShow) imports.push("_$show")
    if (_usesFor) imports.push("_$for")
    const runtimePath = options?.runtimeImportPath ?? "eff"
    output = `import { ${imports.join(", ")} } from "${runtimePath}";\n` + output
  }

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

  if (isControlFlow(tagName)) {
    return transformControlFlow(tagName, attributes, children)
  }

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

// --- Control Flow ---

function transformControlFlow(
  tagName: string,
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  if (tagName === "Show") return transformShow(attributes, children)
  if (tagName === "For") return transformFor(attributes, children)
  throw new Error(`Unknown control flow tag: ${tagName}`)
}

function transformShow(
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  // Extract `when` prop
  let whenExpr: ts.Expression | undefined
  for (const attr of attributes.properties) {
    if (ts.isJsxAttribute(attr) && attr.name.getText() === "when") {
      if (attr.initializer && ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
        whenExpr = attr.initializer.expression
      }
    }
  }
  if (!whenExpr) throw new Error("Show requires a 'when' prop")

  const { statements: renderStmts, returnVar } = compileChildrenToBody(children)

  _usesShow = true
  return showCallExpr(whenExpr, renderStmts, returnVar)
}

function transformFor(
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  // Extract `each` prop
  let eachExpr: ts.Expression | undefined
  for (const attr of attributes.properties) {
    if (ts.isJsxAttribute(attr) && attr.name.getText() === "each") {
      if (attr.initializer && ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
        eachExpr = attr.initializer.expression
      }
    }
  }
  if (!eachExpr) throw new Error("For requires an 'each' prop")

  // Find arrow function child: {(item, i) => <li>...</li>}
  let arrowFn: ts.ArrowFunction | undefined
  for (const child of children) {
    if (ts.isJsxExpression(child) && child.expression && ts.isArrowFunction(child.expression)) {
      arrowFn = child.expression
      break
    }
  }
  if (!arrowFn) throw new Error("For requires an arrow function child")

  // Extract parameter names
  const params = arrowFn.parameters.map((p) => p.name.getText())

  // Extract JSX body from arrow function
  let bodyJsx: ts.JsxElement | ts.JsxSelfClosingElement | undefined
  if (ts.isJsxElement(arrowFn.body)) {
    bodyJsx = arrowFn.body
  } else if (ts.isJsxSelfClosingElement(arrowFn.body)) {
    bodyJsx = arrowFn.body
  } else if (ts.isParenthesizedExpression(arrowFn.body)) {
    const inner = arrowFn.body.expression
    if (ts.isJsxElement(inner)) bodyJsx = inner
    else if (ts.isJsxSelfClosingElement(inner)) bodyJsx = inner
  }
  if (!bodyJsx) throw new Error("For arrow function must return JSX")

  // Compile JSX body to statements
  let renderStmts: ts.Statement[]
  let returnVar: string

  if (ts.isJsxElement(bodyJsx)) {
    const tag = bodyJsx.openingElement.tagName.getText()
    if (isControlFlow(tag) || isComponent(tag)) {
      const nodeVar = generateVarName("node")
      const expr = transformJsxElement(bodyJsx)
      renderStmts = [constDecl(nodeVar, expr)]
      returnVar = nodeVar
    } else {
      const result = buildHtmlElement(tag, bodyJsx.openingElement.attributes, bodyJsx.children)
      renderStmts = result.statements
      returnVar = result.elVar
    }
  } else {
    const tag = bodyJsx.tagName.getText()
    if (isComponent(tag)) {
      const nodeVar = generateVarName("node")
      const expr = transformJsxSelfClosing(bodyJsx)
      renderStmts = [constDecl(nodeVar, expr)]
      returnVar = nodeVar
    } else {
      const result = buildHtmlElement(tag, bodyJsx.attributes, [])
      renderStmts = result.statements
      returnVar = result.elVar
    }
  }

  _usesFor = true
  return forCallExpr(eachExpr, params, renderStmts, returnVar)
}

// --- Compile children to render body (for Show) ---

function compileChildrenToBody(
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): { statements: ts.Statement[]; returnVar: string } {
  const filtered = filterJsxChildren(children)

  if (filtered.length === 1) {
    const child = filtered[0]!
    return compileSingleChild(child)
  }

  // Multiple children — wrap in DocumentFragment
  const fragVar = generateVarName("frag")
  const statements: ts.Statement[] = [
    constDecl(
      fragVar,
      f.createCallExpression(
        f.createPropertyAccessExpression(f.createIdentifier("document"), "createDocumentFragment"),
        undefined,
        []
      )
    ),
  ]
  for (const child of filtered) {
    processChild(fragVar, child, statements)
  }
  return { statements, returnVar: fragVar }
}

function compileSingleChild(
  child: ts.JsxChild
): { statements: ts.Statement[]; returnVar: string } {
  if (ts.isJsxElement(child)) {
    const tag = child.openingElement.tagName.getText()
    if (!isControlFlow(tag) && !isComponent(tag)) {
      const result = buildHtmlElement(tag, child.openingElement.attributes, child.children)
      return { statements: result.statements, returnVar: result.elVar }
    }
    const nodeVar = generateVarName("node")
    return {
      statements: [constDecl(nodeVar, transformJsxElement(child))],
      returnVar: nodeVar,
    }
  }

  if (ts.isJsxSelfClosingElement(child)) {
    const tag = child.tagName.getText()
    if (!isComponent(tag)) {
      const result = buildHtmlElement(tag, child.attributes, [])
      return { statements: result.statements, returnVar: result.elVar }
    }
    const nodeVar = generateVarName("node")
    return {
      statements: [constDecl(nodeVar, transformJsxSelfClosing(child))],
      returnVar: nodeVar,
    }
  }

  // Text or expression
  const textVar = generateVarName("text")
  if (ts.isJsxText(child)) {
    return { statements: [staticTextStmt(textVar, child.text.trim())], returnVar: textVar }
  }
  if (ts.isJsxExpression(child) && child.expression) {
    return { statements: [staticExprTextStmt(textVar, child.expression)], returnVar: textVar }
  }
  return { statements: [staticTextStmt(textVar, "")], returnVar: textVar }
}

// --- HTML Element ---

function buildHtmlElement(
  tagName: string,
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): { statements: ts.Statement[]; elVar: string } {
  const elVar = generateVarName("el")
  const statements: ts.Statement[] = []

  statements.push(createElementStmt(elVar, tagName))

  for (const attr of attributes.properties) {
    if (ts.isJsxAttribute(attr)) {
      processAttribute(elVar, attr, statements)
    }
  }

  for (const child of children) {
    processChild(elVar, child, statements)
  }

  return { statements, elVar }
}

function transformHtmlElement(
  tagName: string,
  attributes: ts.JsxAttributes,
  children: ts.NodeArray<ts.JsxChild> | ts.JsxChild[]
): ts.Expression {
  const { statements, elVar } = buildHtmlElement(tagName, attributes, children)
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

function constDecl(varName: string, expr: ts.Expression): ts.Statement {
  return f.createVariableStatement(
    undefined,
    f.createVariableDeclarationList(
      [f.createVariableDeclaration(varName, undefined, undefined, expr)],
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
