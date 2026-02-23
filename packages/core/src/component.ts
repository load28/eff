// eff - Component System & JSX Runtime
// Fine-grained DOM rendering with Signal reactivity

import { effect, untrack } from "./signal.ts"
import type { Ref } from "./ref.ts"

// --- Types ---

export interface VNode {
  tag: string | ComponentFn<any>
  props: Record<string, any>
  children: ChildNode[]
}

type ChildNode = string | number | VNode | (() => any) | VNode[]

type ComponentFn<P> = (props: P) => VNode

// --- Custom Renderer Registry ---

const customRenderers = new Map<string, (vnode: VNode) => Node | null>()

export function registerRenderer(
  tag: string,
  renderer: (vnode: VNode) => Node | null
): void {
  customRenderers.set(tag, renderer)
}

// --- h (createElement) ---

export function h(
  tag: string | ComponentFn<any>,
  props: Record<string, any> | null,
  ...children: ChildNode[]
): VNode {
  return {
    tag,
    props: props ?? {},
    children,
  }
}

// --- component ---

export function component<P extends Record<string, any>>(
  fn: (props: P) => VNode
): ComponentFn<P> {
  return fn
}

// --- mount ---

export function mount(vnode: VNode, container: HTMLElement): void {
  const el = renderVNode(vnode)
  if (el) container.appendChild(el)
}

// --- Show ---

export function Show(
  props: { when: () => boolean },
  ...children: VNode[]
): VNode {
  return {
    tag: "__show__",
    props: { when: props.when, content: children },
    children: [],
  }
}

// --- For ---

export function For<T>(
  props: { each: () => T[] },
  renderItem: (item: T, index: number) => VNode
): VNode {
  return {
    tag: "__for__",
    props: { each: props.each, renderItem },
    children: [],
  }
}

// --- Internal Rendering ---

function renderVNode(vnode: VNode | string | number | (() => any)): Node | null {
  if (typeof vnode === "string" || typeof vnode === "number") {
    return document.createTextNode(String(vnode))
  }

  if (typeof vnode === "function") {
    return renderReactiveText(vnode)
  }

  if (typeof vnode.tag === "function") {
    return renderComponent(vnode)
  }

  if (vnode.tag === "__show__") {
    return renderShow(vnode)
  }

  if (vnode.tag === "__for__") {
    return renderFor(vnode)
  }

  // Custom renderers (e.g., __outlet__)
  if (typeof vnode.tag === "string") {
    const custom = customRenderers.get(vnode.tag)
    if (custom) return custom(vnode)
  }

  return renderElement(vnode)
}

function renderElement(vnode: VNode): HTMLElement {
  const el = document.createElement(vnode.tag as string)

  for (const [key, value] of Object.entries(vnode.props)) {
    if (key === "ref") {
      const r = value as Ref<HTMLElement>
      r.current = el
    } else if (key.startsWith("on")) {
      const event = key.slice(2).toLowerCase()
      el.addEventListener(event, value)
    } else if (typeof value === "function") {
      renderReactiveAttr(el, key, value)
    } else {
      el.setAttribute(key, String(value))
    }
  }

  for (const child of vnode.children) {
    renderChild(el, child)
  }

  return el
}

function renderChild(parent: HTMLElement, child: ChildNode): void {
  if (child == null) return

  if (Array.isArray(child)) {
    for (const c of child) {
      renderChild(parent, c)
    }
    return
  }

  const node = renderVNode(child as VNode | string | number | (() => any))
  if (node) parent.appendChild(node)
}

function renderReactiveText(fn: () => any): Node {
  const text = document.createTextNode(untrack(() => String(fn())))
  effect(() => {
    text.textContent = String(fn())
  })
  return text
}

function renderReactiveAttr(el: HTMLElement, key: string, fn: () => any): void {
  effect(() => {
    el.setAttribute(key, String(fn()))
  })
}

function renderComponent(vnode: VNode): Node | null {
  const fn = vnode.tag as ComponentFn<any>
  const props = { ...vnode.props }

  if (vnode.children.length > 0) {
    props.children = vnode.children
  }

  const result = fn(props)
  return renderVNode(result)
}

function renderShow(vnode: VNode): DocumentFragment {
  const { when, content } = vnode.props
  const fragment = document.createDocumentFragment()
  const startMarker = document.createComment("show")
  const endMarker = document.createComment("/show")
  fragment.appendChild(startMarker)
  fragment.appendChild(endMarker)

  let currentNodes: Node[] = []

  function renderContent() {
    const children = content as VNode[]
    for (const child of children) {
      const node = renderVNode(child)
      if (node) {
        endMarker.parentNode
          ? endMarker.parentNode.insertBefore(node, endMarker)
          : fragment.insertBefore(node, endMarker)
        currentNodes.push(node)
      }
    }
  }

  function clearContent() {
    for (const node of currentNodes) {
      node.parentNode?.removeChild(node)
    }
    currentNodes = []
  }

  // Initial render
  if (untrack(() => when())) {
    untrack(() => renderContent())
  }

  // Reactive updates
  let isFirst = true
  effect(() => {
    const visible = when()
    if (isFirst) { isFirst = false; return }
    clearContent()
    if (visible) untrack(() => renderContent())
  })

  return fragment
}

function renderFor<T>(vnode: VNode): DocumentFragment {
  const { each, renderItem } = vnode.props
  const fragment = document.createDocumentFragment()
  const startMarker = document.createComment("for")
  const endMarker = document.createComment("/for")
  fragment.appendChild(startMarker)
  fragment.appendChild(endMarker)

  let currentNodes: Node[] = []

  function renderItems(items: T[]) {
    for (let i = 0; i < items.length; i++) {
      const child = renderItem(items[i]!, i)
      const node = renderVNode(child)
      if (node) {
        endMarker.parentNode
          ? endMarker.parentNode.insertBefore(node, endMarker)
          : fragment.insertBefore(node, endMarker)
        currentNodes.push(node)
      }
    }
  }

  function clearItems() {
    for (const node of currentNodes) {
      node.parentNode?.removeChild(node)
    }
    currentNodes = []
  }

  // Initial render
  untrack(() => renderItems(each()))

  // Reactive updates
  let isFirst = true
  effect(() => {
    const items = each() as T[]
    if (isFirst) { isFirst = false; return }
    clearItems()
    untrack(() => renderItems(items))
  })

  return fragment
}

// --- Internal export for extensions (e.g., router Outlet) ---

export { renderVNode as _renderVNode }
