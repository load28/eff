import { describe, test, expect } from "bun:test"
import { signal, computed, effect, batch } from "../src/signal.ts"

describe("signal", () => {
  test("signal을 생성하고 초기값을 읽을 수 있다", () => {
    const count = signal(0)
    expect(count()).toBe(0)
  })

  test("signal의 값을 변경할 수 있다", () => {
    const count = signal(0)
    count.set(1)
    expect(count()).toBe(1)
  })

  test("signal의 값을 함수로 업데이트할 수 있다", () => {
    const count = signal(0)
    count.update(c => c + 1)
    expect(count()).toBe(1)
  })
})

describe("signal - edge cases", () => {
  test("같은 값을 set하면 구독자가 실행되지 않는다", () => {
    const count = signal(0)
    let runCount = 0
    effect(() => {
      count()
      runCount++
    })
    expect(runCount).toBe(1)
    count.set(0) // 같은 값
    expect(runCount).toBe(1)
  })

  test("객체 signal은 참조가 다르면 업데이트된다", () => {
    const obj = signal({ x: 1 })
    let runCount = 0
    effect(() => {
      obj()
      runCount++
    })
    obj.set({ x: 1 }) // 새 참조
    expect(runCount).toBe(2)
  })
})

describe("computed", () => {
  test("signal로부터 파생 상태를 계산할 수 있다", () => {
    const count = signal(2)
    const doubled = computed(() => count() * 2)
    expect(doubled()).toBe(4)
  })

  test("의존하는 signal이 변경되면 computed도 업데이트된다", () => {
    const count = signal(1)
    const doubled = computed(() => count() * 2)
    count.set(5)
    expect(doubled()).toBe(10)
  })

  test("여러 signal에 의존하는 computed", () => {
    const a = signal(1)
    const b = signal(2)
    const sum = computed(() => a() + b())
    expect(sum()).toBe(3)
    a.set(10)
    expect(sum()).toBe(12)
  })

  test("computed 체이닝 (computed가 computed에 의존)", () => {
    const count = signal(1)
    const doubled = computed(() => count() * 2)
    const quadrupled = computed(() => doubled() * 2)
    expect(quadrupled()).toBe(4)
    count.set(3)
    expect(quadrupled()).toBe(12)
  })

  test("다이아몬드 의존성: glitch-free 보장", () => {
    // A → B, A → C, B+C → D
    // A가 변경되면 D는 한번만 계산되어야 하고 중간 상태를 보지 않아야 함
    const a = signal(1)
    const b = computed(() => a() * 2)
    const c = computed(() => a() * 3)
    const d = computed(() => b() + c())

    expect(d()).toBe(5) // 2 + 3

    const values: number[] = []
    effect(() => {
      values.push(d())
    })

    a.set(2)
    // d = 4 + 6 = 10 이어야 하며, 중간 값(4+3=7 등)이 나오면 안됨
    expect(d()).toBe(10)
    expect(values).toEqual([5, 10])
  })

  test("computed는 소비되지 않으면 재계산하지 않는다 (lazy)", () => {
    const count = signal(0)
    let computeCount = 0
    const doubled = computed(() => {
      computeCount++
      return count() * 2
    })

    expect(computeCount).toBe(0) // 아직 읽지 않음
    doubled()
    expect(computeCount).toBe(1)
    doubled() // 캐시됨
    expect(computeCount).toBe(1)
    count.set(1) // dirty
    expect(computeCount).toBe(1) // 아직 읽지 않았으므로 재계산 안함
    doubled()
    expect(computeCount).toBe(2)
  })
})

describe("effect", () => {
  test("signal 변경 시 effect가 실행된다", () => {
    const count = signal(0)
    const values: number[] = []

    effect(() => {
      values.push(count())
    })

    expect(values).toEqual([0]) // 초기 실행
    count.set(1)
    expect(values).toEqual([0, 1])
    count.set(2)
    expect(values).toEqual([0, 1, 2])
  })

  test("effect를 dispose할 수 있다", () => {
    const count = signal(0)
    const values: number[] = []

    const dispose = effect(() => {
      values.push(count())
    })

    count.set(1)
    dispose()
    count.set(2) // dispose 이후 실행 안됨
    expect(values).toEqual([0, 1])
  })

  test("effect 내에서 의존성이 동적으로 변경된다", () => {
    const toggle = signal(true)
    const a = signal("a")
    const b = signal("b")
    const values: string[] = []

    effect(() => {
      values.push(toggle() ? a() : b())
    })

    expect(values).toEqual(["a"])
    a.set("a2")
    expect(values).toEqual(["a", "a2"])
    b.set("b2") // toggle이 true이므로 b를 추적하지 않음
    expect(values).toEqual(["a", "a2"])

    toggle.set(false) // 이제 b를 추적
    expect(values).toEqual(["a", "a2", "b2"])
    a.set("a3") // 더 이상 a를 추적하지 않음
    expect(values).toEqual(["a", "a2", "b2"])
    b.set("b3")
    expect(values).toEqual(["a", "a2", "b2", "b3"])
  })

  test("effect 내에서 computed를 구독할 수 있다", () => {
    const count = signal(0)
    const doubled = computed(() => count() * 2)
    const values: number[] = []

    effect(() => {
      values.push(doubled())
    })

    expect(values).toEqual([0])
    count.set(1)
    expect(values).toEqual([0, 2])
  })
})

describe("batch", () => {
  test("batch 안에서 여러 signal 변경은 한번만 반영된다", () => {
    const a = signal(0)
    const b = signal(0)
    let runCount = 0

    effect(() => {
      a()
      b()
      runCount++
    })

    expect(runCount).toBe(1) // 초기 실행

    batch(() => {
      a.set(1)
      b.set(1)
    })

    expect(runCount).toBe(2) // batch 후 1번만 추가 실행
    expect(a()).toBe(1)
    expect(b()).toBe(1)
  })

  test("중첩 batch는 가장 바깥 batch가 끝날 때 실행된다", () => {
    const a = signal(0)
    let runCount = 0

    effect(() => {
      a()
      runCount++
    })

    batch(() => {
      a.set(1)
      batch(() => {
        a.set(2)
      })
      // 내부 batch 종료 시점에 실행되면 안됨
      a.set(3)
    })

    expect(runCount).toBe(2) // 초기 1 + 바깥 batch 끝 1
    expect(a()).toBe(3)
  })
})
