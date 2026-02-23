// eff - DOM Ref

export interface Ref<T> {
  current: T | null
}

export function ref<T>(): Ref<T> {
  return { current: null }
}
