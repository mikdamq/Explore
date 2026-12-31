import { execSync } from 'node:child_process'

for (const mode of ['production', 'heuristics', 'mirror', 'heuristics-wordpress', 'mirror-wordpress'])
  execSync(`npx vite build --mode ${mode}`, { stdio: 'inherit' })
await import('./wordpress.mjs')
