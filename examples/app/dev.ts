// eff Example App - Dev Server
// Usage: bun run examples/app/dev.ts

import { effPlugin } from "../../packages/compiler/src/plugin.ts"

const PORT = 3000

async function buildBundle() {
  const result = await Bun.build({
    entrypoints: ["./examples/app/main.tsx"],
    outdir: "./examples/app/dist",
    target: "browser",
    format: "esm",
    minify: false,
    sourcemap: "inline",
    plugins: [
      effPlugin({
        runtimeImportPath: "../../packages/core/src/runtime.ts",
      }),
    ],
  })

  if (!result.success) {
    console.error("Build failed:")
    for (const log of result.logs) {
      console.error(log)
    }
    return null
  }

  return result.outputs[0]
}

const htmlContent = await Bun.file("./examples/app/index.html").text()

console.log(`\n  eff Framework Demo`)
console.log(`  http://localhost:${PORT}\n`)

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url)

    // Serve bundle
    if (url.pathname === "/bundle.js") {
      const output = await buildBundle()
      if (!output) {
        return new Response("Build failed", { status: 500 })
      }
      const js = await output.text()
      return new Response(js, {
        headers: { "Content-Type": "application/javascript" },
      })
    }

    // SPA fallback: serve index.html for all routes
    return new Response(htmlContent, {
      headers: { "Content-Type": "text/html" },
    })
  },
})
