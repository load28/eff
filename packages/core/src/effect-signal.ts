// eff - Effect-TS ↔ Signal Bridge
// Converts Effect<A, E, R> into Signal<Result<A, E>>

import { Effect, Runtime, Layer, Exit, Cause } from "effect"
import { signal } from "./signal.ts"
import type { Signal } from "./signal.ts"

// --- Result Type ---

export type Result<A, E> =
  | { readonly _tag: "Pending" }
  | { readonly _tag: "Success"; readonly value: A }
  | { readonly _tag: "Error"; readonly error: E }

export const Result = {
  pending: <A, E>(): Result<A, E> => ({ _tag: "Pending" }),
  success: <A>(value: A): Result<A, never> => ({ _tag: "Success", value }),
  error: <E>(error: E): Result<never, E> => ({ _tag: "Error", error }),
} as const

// --- toSignal ---

interface ToSignalOptions<A, E, R> {
  readonly initial?: A
  readonly layer?: Layer.Layer<R>
}

export function toSignal<A, E>(
  eff: Effect.Effect<A, E, never>,
  options?: Omit<ToSignalOptions<A, E, never>, "layer">
): Signal<Result<A, E>>
export function toSignal<A, E, R>(
  eff: Effect.Effect<A, E, R>,
  options: ToSignalOptions<A, E, R> & { layer: Layer.Layer<R> }
): Signal<Result<A, E>>
export function toSignal<A, E, R>(
  eff: Effect.Effect<A, E, R>,
  options?: ToSignalOptions<A, E, R>
): Signal<Result<A, E>> {
  const initialResult: Result<A, E> = options?.initial !== undefined
    ? Result.success(options.initial) as Result<A, E>
    : Result.pending<A, E>()

  const sig = signal<Result<A, E>>(initialResult)

  const resolvedEffect = options?.layer
    ? Effect.provide(eff, options.layer) as Effect.Effect<A, E, never>
    : eff as Effect.Effect<A, E, never>

  const runnable = Effect.matchCauseEffect(resolvedEffect, {
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause)
      if (failure._tag === "Some") {
        return Effect.sync(() => sig.set(Result.error(failure.value) as Result<A, E>))
      }
      return Effect.sync(() =>
        sig.set(Result.error(new Error("Unexpected error") as unknown as E) as Result<A, E>)
      )
    },
    onSuccess: (value) =>
      Effect.sync(() => sig.set(Result.success(value) as Result<A, E>)),
  })

  Runtime.runFork(Runtime.defaultRuntime)(runnable)

  return sig
}
