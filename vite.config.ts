import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The demo builds to one self-contained HTML file, so it can be hosted anywhere.
export default defineConfig({ plugins: [react(), viteSingleFile()] })
