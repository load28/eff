// eff - Compiled Runtime Helpers
// Minimal runtime functions called by compiler-generated code

import { effect, untrack } from "./signal.ts"

// --- _$show: Conditional rendering ---

export function _$show(
  when: () => boolean,
  render: () => Node
): DocumentFragment {
  const fragment = document.createDocumentFragment()
  const startMarker = document.createComment("show")
  const endMarker = document.createComment("/show")
  fragment.appendChild(startMarker)
  fragment.appendChild(endMarker)

  let currentNodes: Node[] = []

  function renderContent() {
    const node = render()
    const parent = endMarker.parentNode ?? fragment
    parent.insertBefore(node, endMarker)
    currentNodes.push(node)
  }

  function clearContent() {
    for (const node of currentNodes) {
      node.parentNode?.removeChild(node)
    }
    currentNodes = []
  }

  if (untrack(() => when())) {
    untrack(() => renderContent())
  }

  let isFirst = true
  effect(() => {
    const visible = when()
    if (isFirst) { isFirst = false; return }
    clearContent()
    if (visible) untrack(() => renderContent())
  })

  return fragment
}

// --- _$for: List rendering ---

export function _$for<T>(
  each: () => T[],
  renderItem: (item: T, index: number) => Node
): DocumentFragment {
  const fragment = document.createDocumentFragment()
  const startMarker = document.createComment("for")
  const endMarker = document.createComment("/for")
  fragment.appendChild(startMarker)
  fragment.appendChild(endMarker)

  let currentNodes: Node[] = []

  function renderItems(items: T[]) {
    for (let i = 0; i < items.length; i++) {
      const node = renderItem(items[i]!, i)
      const parent = endMarker.parentNode ?? fragment
      parent.insertBefore(node, endMarker)
      currentNodes.push(node)
    }
  }

  function clearItems() {
    for (const node of currentNodes) {
      node.parentNode?.removeChild(node)
    }
    currentNodes = []
  }

  untrack(() => renderItems(each()))

  let isFirst = true
  effect(() => {
    const items = each() as T[]
    if (isFirst) { isFirst = false; return }
    clearItems()
    untrack(() => renderItems(items))
  })

  return fragment
}

// --- _$insert: Universal child insertion ---

export function _$insert(
  parent: Node,
  child: unknown,
  before?: Node
): void {
  if (child == null) return

  if (child instanceof Node) {
    before ? parent.insertBefore(child, before) : parent.appendChild(child)
  } else if (Array.isArray(child)) {
    for (const c of child) _$insert(parent, c, before)
  } else if (typeof child === "function") {
    const text = document.createTextNode("")
    effect(() => { text.textContent = String((child as () => unknown)()) })
    before ? parent.insertBefore(text, before) : parent.appendChild(text)
  } else {
    const text = document.createTextNode(String(child))
    before ? parent.insertBefore(text, before) : parent.appendChild(text)
  }
}

// --- mountDom: Simple mount for compiled output ---

export function mountDom(node: Node, container: HTMLElement): void {
  container.appendChild(node)
}
