import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Each page builds to one self-contained HTML file, so it can be hosted anywhere.
// The single-file plugin takes one entry at a time, hence a build mode per extra page.
export default defineConfig(({ mode }) => ({
  plugins: [react(), viteSingleFile()],
  build: {
    emptyOutDir: mode !== 'heuristics',
    rolldownOptions: { input: mode === 'heuristics' ? 'heuristics.html' : 'index.html' },
  },
}))
