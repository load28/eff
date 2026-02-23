// eff Example App (Compiled JSX)
// JSX → 빌드 시 Direct DOM 코드로 컴파일 (Svelte-style, no Virtual DOM)

import { signal, computed } from "../../packages/core/src/signal.ts"

// ============================================
// 1. Counter 컴포넌트 (Signal 반응성)
// ============================================

function Counter() {
  const count = signal(0)
  const doubled = computed(() => count() * 2)

  return <div class="card">
    <h2>Counter</h2>
    <p>count: <strong>{String(count())}</strong></p>
    <p>doubled: <strong>{String(doubled())}</strong></p>
    <div class="buttons">
      <button onClick={() => count.update(c => c - 1)}>-</button>
      <button onClick={() => count.set(0)}>Reset</button>
      <button onClick={() => count.update(c => c + 1)}>+</button>
    </div>
  </div>
}

// ============================================
// 2. Show + For 데모
// ============================================

function TodoDemo() {
  const items = signal(["Task 1", "Task 2", "Task 3"])
  const showList = signal(true)

  return <div class="card">
    <h2>Show + For Demo</h2>
    <div class="buttons">
      <button onClick={() => showList.update(v => !v)}>Toggle List</button>
      <button onClick={() => items.update(arr => [...arr, `Task ${arr.length + 1}`])}>Add Item</button>
    </div>
    <Show when={() => showList()}>
      <ul class="todo-list">
        <For each={() => items()}>
          {(item, i) => <li>{`${i}: ${item}`}</li>}
        </For>
      </ul>
    </Show>
  </div>
}

// ============================================
// 3. 앱 마운트
// ============================================

function App() {
  return <div>
    <h1>eff Framework Demo</h1>
    <p>JSX compiled to direct DOM operations — no Virtual DOM!</p>
    <div class="features">
      <Counter />
      <TodoDemo />
    </div>
  </div>
}

document.getElementById("app")!.appendChild(App({}))
