// eff Compiler - Code Generation Helpers
// Generates TypeScript AST nodes for direct DOM operations

import ts from "typescript"

const f = ts.factory

// --- Printer ---

const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed })
const emptyFile = ts.createSourceFile("output.ts", "", ts.ScriptTarget.Latest)

export function printNode(node: ts.Node): string {
  return printer.printNode(ts.EmitHint.Unspecified, node, emptyFile)
}

// --- document.createElement ---

export function createElementStmt(varName: string, tag: string): ts.Statement {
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
              "createElement"
            ),
            undefined,
            [f.createStringLiteral(tag)]
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  )
}

// --- el.setAttribute(key, value) ---

export function setAttributeStmt(
  varName: string,
  key: string,
  value: ts.Expression
): ts.Statement {
  return f.createExpressionStatement(
    f.createCallExpression(
      f.createPropertyAccessExpression(
        f.createIdentifier(varName),
        "setAttribute"
      ),
      undefined,
      [f.createStringLiteral(key), value]
    )
  )
}

// --- effect(() => { el.setAttribute(key, expr) }) ---

export function reactiveAttributeStmt(
  varName: string,
  key: string,
  expr: ts.Expression
): ts.Statement {
  return f.createExpressionStatement(
    f.createCallExpression(
      f.createIdentifier("effect"),
      undefined,
      [
        f.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
          f.createBlock(
            [
              f.createExpressionStatement(
                f.createCallExpression(
                  f.createPropertyAccessExpression(
                    f.createIdentifier(varName),
                    "setAttribute"
                  ),
                  undefined,
                  [
                    f.createStringLiteral(key),
                    f.createCallExpression(
                      f.createIdentifier("String"),
                      undefined,
                      [expr]
                    ),
                  ]
                )
              ),
            ],
            true
          )
        ),
      ]
    )
  )
}

// --- parent.appendChild(child) ---

export function appendChildStmt(
  parentVar: string,
  childVar: string
): ts.Statement {
  return f.createExpressionStatement(
    f.createCallExpression(
      f.createPropertyAccessExpression(
        f.createIdentifier(parentVar),
        "appendChild"
      ),
      undefined,
      [f.createIdentifier(childVar)]
    )
  )
}

// --- const _text = document.createTextNode("text") ---

export function staticTextStmt(varName: string, text: string): ts.Statement {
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
            [f.createStringLiteral(text)]
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  )
}

// --- Reactive text: createTextNode + effect ---

export function reactiveTextStmt(
  varName: string,
  expr: ts.Expression
): ts.Statement[] {
  const createText = f.createVariableStatement(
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
            [f.createStringLiteral("")]
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  )

  const effectUpdate = f.createExpressionStatement(
    f.createCallExpression(
      f.createIdentifier("effect"),
      undefined,
      [
        f.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
          f.createBlock(
            [
              f.createExpressionStatement(
                f.createBinaryExpression(
                  f.createPropertyAccessExpression(
                    f.createIdentifier(varName),
                    "textContent"
                  ),
                  ts.SyntaxKind.EqualsToken,
                  f.createCallExpression(
                    f.createIdentifier("String"),
                    undefined,
                    [expr]
                  )
                )
              ),
            ],
            true
          )
        ),
      ]
    )
  )

  return [createText, effectUpdate]
}

// --- el.addEventListener(event, handler) ---

export function eventListenerStmt(
  varName: string,
  propName: string,
  handler: ts.Expression
): ts.Statement {
  const eventName = propName.slice(2).toLowerCase()
  return f.createExpressionStatement(
    f.createCallExpression(
      f.createPropertyAccessExpression(
        f.createIdentifier(varName),
        "addEventListener"
      ),
      undefined,
      [f.createStringLiteral(eventName), handler]
    )
  )
}

// --- ref.current = el ---

export function setRefStmt(
  varName: string,
  refExpr: ts.Expression
): ts.Statement {
  return f.createExpressionStatement(
    f.createBinaryExpression(
      f.createPropertyAccessExpression(refExpr, "current"),
      ts.SyntaxKind.EqualsToken,
      f.createIdentifier(varName)
    )
  )
}

// --- _$show(condition, () => { ...stmts; return _el }) ---

export function showCallExpr(
  condition: ts.Expression,
  renderStmts: ts.Statement[],
  returnVar: string
): ts.Expression {
  return f.createCallExpression(
    f.createIdentifier("_$show"),
    undefined,
    [
      condition,
      f.createArrowFunction(
        undefined,
        undefined,
        [],
        undefined,
        f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
        f.createBlock(
          [
            ...renderStmts,
            f.createReturnStatement(f.createIdentifier(returnVar)),
          ],
          true
        )
      ),
    ]
  )
}

// --- _$for(each, (item, i) => { ...stmts; return _el }) ---

export function forCallExpr(
  eachExpr: ts.Expression,
  params: string[],
  renderStmts: ts.Statement[],
  returnVar: string
): ts.Expression {
  return f.createCallExpression(
    f.createIdentifier("_$for"),
    undefined,
    [
      eachExpr,
      f.createArrowFunction(
        undefined,
        undefined,
        params.map((p) =>
          f.createParameterDeclaration(undefined, undefined, p)
        ),
        undefined,
        f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
        f.createBlock(
          [
            ...renderStmts,
            f.createReturnStatement(f.createIdentifier(returnVar)),
          ],
          true
        )
      ),
    ]
  )
}

// --- IIFE wrapper ---

export function wrapIIFE(
  statements: ts.Statement[],
  returnVar: string
): ts.Expression {
  return f.createCallExpression(
    f.createParenthesizedExpression(
      f.createArrowFunction(
        undefined,
        undefined,
        [],
        undefined,
        f.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
        f.createBlock(
          [
            ...statements,
            f.createReturnStatement(f.createIdentifier(returnVar)),
          ],
          true
        )
      )
    ),
    undefined,
    []
  )
}
