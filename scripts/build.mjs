import { exec } from 'node:child_process'
import { promisify } from 'node:util'

const build = (mode) => promisify(exec)(`npx vite build --mode ${mode}`)
const pages = ['heuristics', 'mirror', 'diamond', 'laws', 'journey', 'puck', 'knob']

// The first build empties dist, so it runs alone. The rest go three at a time.
await build('production')
const queue = pages.flatMap((page) => [page, `${page}-wordpress`])
await Promise.all(
  [1, 2, 3].map(async () => {
    for (let mode; (mode = queue.shift()); ) await build(mode)
  }),
)
await import('./wordpress.mjs')
