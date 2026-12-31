# Radial dial

A radial command dial for React. A pill opens into a ring of tools: direction picks a tool, and pulling farther out reveals its actions.

```bash
npm install
npm run dev     # demo at /, other pieces at /heuristics.html, /mirror.html, /diamond.html, /laws.html, /journey.html, /puck.html and /knob.html
npm test        # geometry and spring tests
npm run build   # one self-contained HTML file per page in dist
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

## Heuristic evaluation

`src/heuristics` uses the same dial to run a heuristic evaluation: ten wedges for Jakob Nielsen's usability heuristics, with his 0 to 4 severity scale on the outer ring. It has a red and a black skin, set entirely through the `--rd-*` variables, and shows these extra props:

- `keepOpen`: stay open after each choice, with actions on show as soon as a tool is highlighted.
- `marks`: colour a tool and its chosen action.
- `rim`: replace the colours of the glowing edge.
- `trigger`: set the text and icon of the closed pill.
- `onHighlight`: follow what is being pointed at.

## RTL mirror

`src/mirror` is a separate piece about right-to-left design. A seam turns a banking app from English to Arabic. The layout mirrors through `dir="rtl"`; five parts refuse to flip and explain why.

- `Screen.tsx`: the bank app, one markup for both languages.
- `keepers.tsx`: the five parts that refuse, with their explanations in both languages.
- `engine.ts`: the seam, the turning slats and the refusals.

## Double Diamond

`src/diamond` is the design process as one component. A pill unfolds into two diamonds around a disc. Left and right travel through the phases, pulling away from the middle opens a diamond wider, and one method per phase lights a path.

- `phases.ts`: the four phases and their methods. Edit this to change the content; each phase needs five methods.
- `geometry.ts`: layout, slat borders and hit testing, for the wide and the phone layout.
- `engine.ts`: springs and drawing.

## Laws of UX button

`src/laws` is one button that proves eight laws by how it behaves, and times you while it does.

- `laws.ts`: a small script per law: the pieces the button becomes and what a press does. Pure functions, so the rules are unit tested.
- `engine.ts`: springs that split, move and fold the pieces.
- `src/shared/poster.tsx`: the red and black page this and the Double Diamond stand on.

## Journey String

`src/journey` is a user journey map as one string. Pull a face up for delight or down for frustration. A weight slides to the worst step, and turns into a balloon once nothing is bad.

- `steps.ts`: the steps, where they start and how to fix them. Edit this to tell another journey.
- `string.ts`: the curve, the vibration and the rule for the worst step.
- `engine.ts`: springs and drawing.
- `sound.ts`: optional plucked notes, off by default.

## Priority Puck

`src/puck` is a short game about impact and effort. One puck, seven calls: first impact, then effort, then both, then a final choice and a score.

- `game.ts`: the ideas, the rules and all the words. Pure functions, unit tested.
- `engine.ts`: holding, throwing, bouncing and settling.

## Contrast Knob

`src/knob` is a short game about contrast. Turn the knob until the text looks readable, press it, and see the real WCAG ratio. Six rounds, then a score for the eye.

- `game.ts`: the rounds, the rules and all the words. Pure functions, unit tested.
- `contrast.ts`: the WCAG formula. Faces are flat colours, so the number shown is the contrast on screen.
- `engine.ts`: turning and drawing.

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

## WordPress

`npm run build` also writes `dist/heuristics-elementor.html`, `dist/mirror-elementor.html`, `dist/diamond-elementor.html`, `dist/laws-elementor.html`, `dist/journey-elementor.html`, `dist/puck-elementor.html` and `dist/knob-elementor.html`, snippets for an Elementor HTML widget. Each holds its page on Preact in an iframe, so theme styles cannot affect it, plus plain text for search engines.
