// eff - History Integration
// Browser History API wrapper + Memory History for testing

export interface HistoryManager {
  readonly push: (path: string) => void
  readonly replace: (path: string) => void
  readonly getCurrentPath: () => string
  readonly listen: (callback: (path: string) => void) => () => void
}

// --- Browser History ---

export function createBrowserHistory(): HistoryManager {
  const listeners = new Set<(path: string) => void>()

  function notify(path: string): void {
    for (const listener of listeners) {
      listener(path)
    }
  }

  return {
    push(path: string): void {
      window.history.pushState(null, "", path)
      notify(path)
    },
    replace(path: string): void {
      window.history.replaceState(null, "", path)
      notify(path)
    },
    getCurrentPath(): string {
      return window.location.pathname
    },
    listen(callback: (path: string) => void): () => void {
      listeners.add(callback)
      const onPopState = () => callback(window.location.pathname)
      window.addEventListener("popstate", onPopState)
      return () => {
        listeners.delete(callback)
        window.removeEventListener("popstate", onPopState)
      }
    },
  }
}

// --- Memory History (testing) ---

export function createMemoryHistory(initialPath = "/"): HistoryManager {
  let currentPath = initialPath
  const listeners = new Set<(path: string) => void>()

  function notify(path: string): void {
    for (const listener of listeners) {
      listener(path)
    }
  }

  return {
    push(path: string): void {
      currentPath = path
      notify(path)
    },
    replace(path: string): void {
      currentPath = path
      notify(path)
    },
    getCurrentPath(): string {
      return currentPath
    },
    listen(callback: (path: string) => void): () => void {
      listeners.add(callback)
      return () => { listeners.delete(callback) }
    },
  }
}
