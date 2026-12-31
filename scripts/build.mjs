import { execSync } from 'node:child_process'

for (const mode of ['production', 'heuristics', 'mirror', 'diamond', 'heuristics-wordpress', 'mirror-wordpress', 'diamond-wordpress'])
  execSync(`npx vite build --mode ${mode}`, { stdio: 'inherit' })
await import('./wordpress.mjs')
