// eff Compiler - JSX Utilities
// Helper functions for JSX AST analysis

import ts from "typescript"

let counter = 0

export function isComponent(tagName: string): boolean {
  return tagName.charAt(0) === tagName.charAt(0).toUpperCase() &&
    tagName.charAt(0) !== tagName.charAt(0).toLowerCase()
}

export function isEventHandler(propName: string): boolean {
  return propName.length > 2 &&
    propName.startsWith("on") &&
    propName.charAt(2) === propName.charAt(2).toUpperCase()
}

export function isReactiveExpression(node: ts.Node): boolean {
  if (ts.isCallExpression(node)) return true
  if (ts.isArrowFunction(node)) return true
  if (ts.isFunctionExpression(node)) return true

  let found = false
  node.forEachChild((child) => {
    if (found) return
    if (isReactiveExpression(child)) {
      found = true
    }
  })
  return found
}

export function generateVarName(prefix: string): string {
  return `_${prefix}${counter++}`
}

export function resetCounter(): void {
  counter = 0
}

const CONTROL_FLOW_TAGS = new Set(["Show", "For"])

export function isControlFlow(tagName: string): boolean {
  return CONTROL_FLOW_TAGS.has(tagName)
}
