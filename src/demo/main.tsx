import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RadialDial } from '../radial-dial'
import { tools } from './tools'
import './demo.css'

const dark = matchMedia('(prefers-color-scheme: dark)')

function toggleTheme() {
  const root = document.documentElement
  const isDark = root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches
  root.dataset.theme = isDark ? 'light' : 'dark'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main>
      <RadialDial tools={tools} defaultValue={{ tool: 'focus' }} />
    </main>
    <button className="theme" type="button" onClick={toggleTheme} aria-label="Switch light or dark theme">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" />
      </svg>
    </button>
  </StrictMode>,
)
