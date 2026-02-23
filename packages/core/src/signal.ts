// eff - Reactive Signal Core
// Push-Pull based fine-grained reactivity
// Architecture: mark-dirty phase + deferred effect flush (glitch-free)

// --- Types ---

export interface ReadonlySignal<T> {
  (): T
}

export interface Signal<T> extends ReadonlySignal<T> {
  set(value: T): void
  update(fn: (current: T) => T): void
}

interface Observer {
  _deps: Set<Set<Observer>>
  _markDirty(): void
}

interface EffectNode extends Observer {
  _run(): void
  _disposed: boolean
}

// --- Global State ---

let activeObserver: Observer | null = null
let batchDepth = 0
const pendingEffects = new Set<EffectNode>()

// --- Dependency Tracking ---

function track(subscribers: Set<Observer>) {
  if (activeObserver !== null) {
    subscribers.add(activeObserver)
    activeObserver._deps.add(subscribers)
  }
}

function cleanupDeps(observer: Observer) {
  for (const depSet of observer._deps) {
    depSet.delete(observer)
  }
  observer._deps.clear()
}

// --- Signal ---

export function signal<T>(initialValue: T): Signal<T> {
  let value = initialValue
  const subscribers = new Set<Observer>()

  const read = () => {
    track(subscribers)
    return value
  }

  read.set = (newValue: T) => {
    if (Object.is(value, newValue)) return
    value = newValue
    const subs = [...subscribers]
    for (const sub of subs) {
      sub._markDirty()
    }
    if (batchDepth === 0) flushEffects()
  }

  read.update = (fn: (current: T) => T) => {
    read.set(fn(value))
  }

  return read as Signal<T>
}

// --- Computed ---

export function computed<T>(fn: () => T): ReadonlySignal<T> {
  let cachedValue: T
  let dirty = true
  const subscribers = new Set<Observer>()

  const node: Observer = {
    _deps: new Set(),
    _markDirty() {
      if (!dirty) {
        dirty = true
        const subs = [...subscribers]
        for (const sub of subs) {
          sub._markDirty()
        }
      }
    },
  }

  const read = () => {
    track(subscribers)
    if (dirty) {
      cleanupDeps(node)
      const prev = activeObserver
      activeObserver = node
      cachedValue = fn()
      activeObserver = prev
      dirty = false
    }
    return cachedValue
  }

  return read as ReadonlySignal<T>
}

// --- Effect ---

export function effect(fn: () => void): () => void {
  const node: EffectNode = {
    _deps: new Set(),
    _disposed: false,
    _markDirty() {
      if (!node._disposed) {
        pendingEffects.add(node)
      }
    },
    _run() {
      if (node._disposed) return
      cleanupDeps(node)
      const prev = activeObserver
      activeObserver = node
      fn()
      activeObserver = prev
    },
  }

  node._run()

  return () => {
    node._disposed = true
    cleanupDeps(node)
  }
}

// --- Untrack ---

export function untrack<T>(fn: () => T): T {
  const prev = activeObserver
  activeObserver = null
  const result = fn()
  activeObserver = prev
  return result
}

// --- Batch ---

export function batch(fn: () => void): void {
  batchDepth++
  fn()
  batchDepth--
  if (batchDepth === 0) flushEffects()
}

// --- Internal ---

function flushEffects() {
  while (pendingEffects.size > 0) {
    const effects = [...pendingEffects]
    pendingEffects.clear()
    for (const eff of effects) {
      eff._run()
    }
  }
}
