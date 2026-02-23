// eff Example App
// 모든 5개 레이어를 활용하는 간단한 데모

import { signal, computed, effect, batch } from "../../packages/core/src/signal.ts"
import { h, component, mount, Show, For } from "../../packages/core/src/component.ts"
import { ref } from "../../packages/core/src/ref.ts"
import { toSignal, Result } from "../../packages/core/src/effect-signal.ts"
import { Effect, Duration } from "effect"
import {
  createRoute,
  createRouter,
  Router,
  Outlet,
  Link,
} from "../../packages/core/src/router/components.ts"
import { createBrowserHistory } from "../../packages/core/src/router/history.ts"

// ============================================
// 1. Counter 컴포넌트 (Signal 반응성)
// ============================================

const Counter = component((_props: {}) => {
  const count = signal(0)
  const doubled = computed(() => count() * 2)

  return h("div", { class: "card" },
    h("h2", null, "Counter"),
    h("p", null, "count: ", h("strong", null, () => String(count()))),
    h("p", null, "doubled: ", h("strong", null, () => String(doubled()))),
    h("div", { class: "buttons" },
      h("button", { onClick: () => count.update(c => c - 1) }, "-"),
      h("button", { onClick: () => count.set(0) }, "Reset"),
      h("button", { onClick: () => count.update(c => c + 1) }, "+"),
    ),
  )
})

// ============================================
// 2. Todo 컴포넌트 (Signal + For + Show)
// ============================================

interface Todo {
  id: number
  text: string
  done: boolean
}

const TodoApp = component((_props: {}) => {
  const todos = signal<Todo[]>([
    { id: 1, text: "eff 프레임워크 만들기", done: true },
    { id: 2, text: "예제 앱 작성하기", done: false },
    { id: 3, text: "프로덕션 배포하기", done: false },
  ])
  const inputRef = ref<HTMLInputElement>()
  const filter = signal<"all" | "active" | "done">("all")

  const filteredTodos = computed(() => {
    const f = filter()
    const all = todos()
    if (f === "active") return all.filter(t => !t.done)
    if (f === "done") return all.filter(t => t.done)
    return all
  })

  const remaining = computed(() => todos().filter(t => !t.done).length)

  let nextId = 4

  function addTodo() {
    const input = inputRef.current
    if (!input || !input.value.trim()) return
    todos.update(list => [...list, { id: nextId++, text: input.value.trim(), done: false }])
    input.value = ""
  }

  function toggleTodo(id: number) {
    todos.update(list =>
      list.map(t => t.id === id ? { ...t, done: !t.done } : t)
    )
  }

  function removeTodo(id: number) {
    todos.update(list => list.filter(t => t.id !== id))
  }

  return h("div", { class: "card" },
    h("h2", null, "Todo List"),
    h("div", { class: "todo-input" },
      h("input", {
        ref: inputRef,
        type: "text",
        placeholder: "할 일 입력...",
        onKeydown: (e: KeyboardEvent) => { if (e.key === "Enter") addTodo() },
      }),
      h("button", { onClick: addTodo }, "추가"),
    ),
    h("div", { class: "filters" },
      h("button", {
        class: () => filter() === "all" ? "active" : "",
        onClick: () => filter.set("all"),
      }, "전체"),
      h("button", {
        class: () => filter() === "active" ? "active" : "",
        onClick: () => filter.set("active"),
      }, "미완료"),
      h("button", {
        class: () => filter() === "done" ? "active" : "",
        onClick: () => filter.set("done"),
      }, "완료"),
    ),
    h("ul", { class: "todo-list" },
      For({ each: () => filteredTodos() }, (todo) =>
        h("li", { class: todo.done ? "done" : "" },
          h("input", {
            type: "checkbox",
            ...(todo.done ? { checked: "" } : {}),
            onChange: () => toggleTodo(todo.id),
          }),
          h("span", null, todo.text),
          h("button", { class: "remove", onClick: () => removeTodo(todo.id) }, "×"),
        )
      )
    ),
    h("p", { class: "remaining" }, () => `${remaining()}개 남음`),
  )
})

// ============================================
// 3. Effect 연동 (비동기 데이터 로딩)
// ============================================

interface User {
  id: number
  name: string
  email: string
}

// 가짜 API (Effect로 모델링)
const fakeUsers: User[] = [
  { id: 1, name: "김철수", email: "kim@eff.dev" },
  { id: 2, name: "이영희", email: "lee@eff.dev" },
  { id: 3, name: "박지민", email: "park@eff.dev" },
]

const fetchUsers = Effect.delay(
  Effect.succeed(fakeUsers),
  Duration.millis(1000)
)

const AsyncDemo = component((_props: {}) => {
  const users = toSignal(fetchUsers)

  return h("div", { class: "card" },
    h("h2", null, "Effect 비동기 로딩"),
    Show({ when: () => users()._tag === "Pending" },
      h("p", { class: "loading" }, "로딩 중..."),
    ),
    Show({ when: () => users()._tag === "Success" },
      h("ul", null,
        For({
          each: () => users()._tag === "Success" ? (users() as any).value : [],
        }, (user: User) =>
          h("li", null, `${user.name} (${user.email})`)
        )
      ),
    ),
    Show({ when: () => users()._tag === "Error" },
      h("p", { class: "error" }, "에러 발생!"),
    ),
  )
})

// ============================================
// 4. 라우팅 설정
// ============================================

const HomePage = component((_props: any) =>
  h("div", null,
    h("h1", null, "eff Framework Demo"),
    h("p", null, "Effect-TS 기반 프론트엔드 프레임워크"),
    h("div", { class: "features" },
      h(Counter, {}),
      h(TodoApp, {}),
      h(AsyncDemo, {}),
    ),
  )
)

const AboutPage = component((_props: any) =>
  h("div", null,
    h("h1", null, "About eff"),
    h("div", { class: "card" },
      h("h2", null, "아키텍처"),
      h("ul", null,
        h("li", null, "Layer 1: Signal — push-pull 반응성, glitch-free"),
        h("li", null, "Layer 2: Effect Integration — toSignal(), Result 패턴"),
        h("li", null, "Layer 3: Component System — h(), mount(), Show, For"),
        h("li", null, "Layer 4: Compiler — JSX → Direct DOM 변환"),
        h("li", null, "Layer 5: Routing — 타입 안전 라우팅, Effect 로더"),
      ),
    ),
    h("div", { class: "card" },
      h("h2", null, "핵심 원칙"),
      h("p", null, "암묵적인 것을 명시적으로, 런타임을 컴파일 타임으로"),
      h("ul", null,
        h("li", null, "에러는 값으로 처리 (Result 패턴)"),
        h("li", null, "의존성은 Effect Layer로 주입"),
        h("li", null, "Signal로 fine-grained 반응성"),
        h("li", null, "Virtual DOM 없이 직접 DOM 조작"),
      ),
    ),
  )
)

const UserPage = component((props: any) => {
  const userId = props.params?.userId ?? "?"
  const loaderData = props.loaderData

  return h("div", null,
    h("h1", null, `User: ${userId}`),
    h("div", { class: "card" },
      Show({ when: () => loaderData()._tag === "Pending" },
        h("p", { class: "loading" }, "유저 정보 로딩 중..."),
      ),
      Show({ when: () => loaderData()._tag === "Success" },
        h("div", null, () => {
          const result = loaderData()
          if (result._tag === "Success") {
            const user = result.value as User
            return `${user.name} — ${user.email}`
          }
          return ""
        }),
      ),
    ),
    h("p", null, h(Link, { to: "/" }, "← 홈으로")),
  )
})

// 라우트 정의
const homeRoute = createRoute({
  path: "/",
  component: (_props) => HomePage({}),
})

const aboutRoute = createRoute({
  path: "/about",
  component: (_props) => AboutPage({}),
})

const userRoute = createRoute({
  path: "/users/$userId",
  component: (props) => UserPage(props),
  loader: ({ params }) =>
    Effect.delay(
      Effect.succeed(
        fakeUsers.find(u => u.id === Number(params.userId)) ?? { id: 0, name: "Unknown", email: "?" }
      ),
      Duration.millis(500)
    ),
})

// 라우터 생성
const router = createRouter({
  routes: [homeRoute, aboutRoute, userRoute],
  history: createBrowserHistory(),
})

// ============================================
// 5. 앱 마운트
// ============================================

const App = component((_props: {}) =>
  h(Router, { router },
    h("nav", null,
      h(Link, { to: "/" }, "홈"),
      h(Link, { to: "/about" }, "소개"),
      h(Link, { to: "/users/$userId", params: { userId: "1" } }, "김철수"),
      h(Link, { to: "/users/$userId", params: { userId: "2" } }, "이영희"),
      h(Link, { to: "/users/$userId", params: { userId: "3" } }, "박지민"),
    ),
    h(Outlet, {}),
  )
)

mount(h(App, {}), document.getElementById("app")!)
