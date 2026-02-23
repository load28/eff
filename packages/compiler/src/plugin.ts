// eff Compiler - Bun Plugin
// Integrates the eff JSX transformer into Bun's build pipeline

import type { BunPlugin } from "bun"
import { transform } from "./transformer.ts"

export function effPlugin(): BunPlugin {
  return {
    name: "eff-jsx",
    setup(build) {
      build.onLoad({ filter: /\.tsx$/ }, async (args) => {
        const source = await Bun.file(args.path).text()
        const contents = transform(source, args.path)
        return {
          contents,
          loader: "ts",
        }
      })
    },
  }
}
