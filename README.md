# Radial dial

A radial command dial for React. A pill opens into a ring of tools: direction picks a tool, and pulling farther out reveals its actions.

```bash
npm install
npm run dev     # demo
npm test        # geometry and spring tests
npm run build   # one self-contained dist/index.html
```

## Use

```tsx
import { RadialDial, type DialTool } from './radial-dial'

// Define tools outside the component (or memoise them): a new array rebuilds the dial.
const tools: DialTool[] = [
  {
    id: 'mail',
    label: 'Mail',
    icon: <path d="…" />, // drawn on a 24 × 24 grid
    readout: { value: '3', label: 'unread messages' },
    actions: [{ id: 'compose', label: 'Write' }],
  },
  // …
]

<RadialDial tools={tools} onSelect={({ tool, action }) => {}} />
```

Copy `src/radial-dial` into a project to use it. React is its only dependency. Colours are the `--rd-*` variables at the top of `radial-dial.css`; they use `light-dark()`, so they follow the page's `color-scheme`.

## Controls

| Input | Behaviour |
| --- | --- |
| Mouse | Click to open, point, click to choose. Or press, drag and release in one move. |
| Touch | Tap to open and tap a tool, or drag and release. |
| Keyboard | Space opens. ← → move, ↑ enters actions, ↓ goes back, Enter chooses, Esc closes, letters jump. |

## How it is built

- `geometry.ts`: the fisheye layout, wedge paths and hit testing, as pure functions.
- `spring.ts`: a damped spring that keeps its velocity when interrupted.
- `engine.ts`: animates by writing to the DOM and canvas directly, and sleeps when nothing moves.
- `RadialDial.tsx`: state, input and accessibility.

With reduced motion on, shapes change instantly and only fades remain.
