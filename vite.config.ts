import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Each page builds to one self-contained HTML file, so it can be hosted anywhere.
// The single-file plugin takes one entry at a time, hence one build mode per page.
// A "-wordpress" suffix builds the same page on Preact, small enough to paste into a page builder.
export default defineConfig(({ mode }) => {
  const [, page, slim] = mode.match(/^(heuristics|mirror|diamond|laws|journey|puck|knob)(-wordpress)?$/) ?? []
  return {
    plugins: [react(), viteSingleFile()],
    resolve: {
      alias: slim
        ? [
            { find: 'react-dom/client', replacement: 'preact/compat/client' },
            { find: 'react/jsx-runtime', replacement: 'preact/jsx-runtime' },
            { find: /^react(-dom)?$/, replacement: 'preact/compat' },
          ]
        : [],
    },
    build: {
      outDir: slim ? 'dist/wordpress' : 'dist',
      emptyOutDir: !page,
      rolldownOptions: { input: `${page ?? 'index'}.html` },
    },
  }
})
