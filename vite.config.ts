import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Each page builds to one self-contained HTML file, so it can be hosted anywhere.
// The single-file plugin takes one entry at a time, hence a build mode per extra page.
// "wordpress" is the heuristics page on Preact, small enough to paste into a page builder.
export default defineConfig(({ mode }) => {
  const slim = mode === 'wordpress'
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
      emptyOutDir: mode === 'production',
      rolldownOptions: { input: mode === 'production' ? 'index.html' : 'heuristics.html' },
    },
  }
})
