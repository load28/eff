// eff Compiler
// JSX → Direct DOM transformer

export { transform, effTransformer } from "./transformer.ts"
export { effPlugin } from "./plugin.ts"
export {
  isComponent,
  isEventHandler,
  isReactiveExpression,
} from "./jsx-utils.ts"
