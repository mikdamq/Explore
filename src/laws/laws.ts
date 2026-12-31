/** Every law is a small script for one button: which pieces it becomes, and what a press does. */

export interface Piece {
  /** Offset from the centre of the stage. */
  x: number
  y: number
  w: number
  h: number
  label?: string
  note?: string
  /** Spoken name, for pieces without a visible label. */
  aria?: string
  tone?: 'odd' | 'dull'
  size?: number
  /** How much of the piece is filled, 0 to 1. */
  fill?: number
}

export interface Scene {
  pieces: Piece[]
  hint: string
  /** Moves on by itself after this many milliseconds. */
  wait?: number
  /** The button is ignoring you: no press feedback at all. */
  dead?: boolean
}

export interface Play {
  /** 0 is the resting button with the law's name; the script runs from 1. */
  step: number
  since: number
  times: number[]
  /** Presses made while the button was not listening. */
  extra: number
  roll: number
  result: { label: string; note: string } | null
}

type Move = Partial<Play> | 'no'

interface Law {
  name: string
  statement: string
  tease: string
  scene: (play: Play, narrow: boolean) => Scene
  press: (play: Play, id: number, at: number) => Move
  timer?: (play: Play) => Move
}

const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`
const done = (label: string, note: string): Move => ({ result: { label, note } })
const timed = (play: Play, at: number) => [...play.times, at - play.since]
const next = (play: Play): Move => ({ step: play.step + 1 })

const choices = ['Archive', 'Copy', 'Print', 'Move', 'Send', 'Edit', 'Pin', 'Share', 'Delete']
const hick = (play: Play) =>
  play.step === 1 ? ['Save', 'Undo'] : choices.map((_, i) => choices[(i + play.roll) % 9])

const TAPS = 10
const digits = ['490', '218', '537', '164']
const news = ['Big news!', 'Bigger news!', 'Even bigger news!']

export const laws: Law[] = [
  {
    name: 'Fitts’s law',
    statement: 'The smaller and farther a target is, the longer it takes to hit.',
    tease: 'Press it, then catch it.',
    scene: ({ step }, narrow) => {
      const at = narrow
        ? [[0, 70, 220, 84], [100, -150, 92, 50], [-158, 178, 26, 26]]
        : [[90, 0, 240, 88], [270, -130, 112, 52], [-390, 170, 24, 24]]
      const [x, y, w, h] = at[step - 1]
      return {
        pieces: [{ x, y, w, h, label: step === 3 ? undefined : step === 1 ? 'Catch me' : 'Again', aria: 'Catch me', size: step === 1 ? 26 : 19 }],
        hint: ['Big and near. Press it.', 'Smaller and farther. Press it.', 'Tiny and far. Press it.'][step - 1],
      }
    },
    press: (play, _, at) => {
      const times = timed(play, at)
      if (play.step < 3) return { ...(next(play) as Partial<Play>), times }
      return done(
        `${secs(times[0])} → ${secs(times[2])}`,
        times[2] > times[0] ? 'your time: big and near, tiny and far' : 'your time: you beat it this once',
      )
    },
  },
  {
    name: 'Hick’s law',
    statement: 'More choices make every decision slower.',
    tease: 'Press it, then choose.',
    scene: (play, narrow) => {
      const labels = hick(play)
      const two = play.step === 1
      const [w, h, gap] = two ? (narrow ? [150, 84, 16] : [210, 88, 20]) : narrow ? [112, 68, 10] : [172, 74, 14]
      return {
        pieces: labels.map((label, i) => ({
          x: two ? (i - 0.5) * (w + gap) : ((i % 3) - 1) * (w + gap),
          y: two ? 0 : (Math.floor(i / 3) - 1) * (h + gap),
          w,
          h,
          label,
          size: two ? 24 : 20,
        })),
        hint: `Press “${two ? 'Save' : 'Send'}”.`,
      }
    },
    press: (play, id, at) => {
      const wanted = play.step === 1 ? 'Save' : 'Send'
      if (hick(play)[id] !== wanted) return 'no'
      const times = timed(play, at)
      if (play.step === 1) return { step: 2, times }
      return done(
        `${secs(times[0])} → ${secs(times[1])}`,
        times[1] > times[0] ? 'your time: two choices, then nine' : 'your time: nine did not slow you',
      )
    },
  },
  {
    name: 'Doherty threshold',
    statement: 'Answer within 0.4 seconds, and people stay in the flow.',
    tease: 'Press it, and feel how fast it answers.',
    scene: ({ step }, narrow) => {
      const box = { x: 0, y: 0, w: narrow ? 250 : 280, h: 92, size: 26 }
      if (step === 2) return { pieces: [{ ...box, label: 'Done', tone: 'odd' }], hint: 'Instant.', wait: 1100 }
      return {
        pieces: [{ ...box, label: step === 1 ? 'Press me' : 'Press again' }],
        hint: step === 1 ? 'Press it once.' : 'Same button. Press it again.',
        dead: step >= 3,
        wait: step === 4 ? 1800 : undefined,
      }
    },
    press: (play) =>
      play.step === 4 ? { extra: play.extra + 1 } : play.step === 2 ? {} : next(play),
    timer: (play) =>
      play.step === 2
        ? next(play)
        : done(
            'Instant, then 1.8 s',
            play.extra
              ? `you pressed ${play.extra} more time${play.extra > 1 ? 's' : ''} while waiting`
              : 'long enough to wonder if it broke',
          ),
  },
  {
    name: 'Miller’s law',
    statement: 'People hold about seven things in mind, so group the rest.',
    tease: 'Press it, then read it once.',
    scene: ({ step }, narrow) => {
      if (step === 1)
        return {
          pieces: [{ x: 0, y: 0, w: narrow ? 330 : 430, h: 100, label: digits.join(''), size: narrow ? 32 : 42 }],
          hint: 'Read it once and look away. Then press it.',
        }
      const w = narrow ? 80 : 150
      const gap = narrow ? 8 : 16
      return {
        pieces: digits.map((label, i) => ({ x: (i - 1.5) * (w + gap), y: 0, w, h: 100, label, size: narrow ? 28 : 42 })),
        hint: 'Same number, in four pieces. Try again, then press any.',
      }
    },
    press: (play) =>
      play.step === 1 ? next(play) : done('12 digits → 4 chunks', 'the same number, easier to hold'),
  },
  {
    name: 'Von Restorff effect',
    statement: 'The one that looks different is the one people notice.',
    tease: 'Press it, then press any one.',
    scene: ({ roll }, narrow) => ({
      pieces: Array.from({ length: 7 }, (_, i) => {
        const odd = i === roll % 7
        const base = narrow ? { w: 104, h: 74 } : { w: 98, h: 88 }
        // On a phone: rows of two, three and two.
        const [row, col, count] = i < 2 ? [0, i, 2] : i < 5 ? [1, i - 2, 3] : [2, i - 5, 2]
        return {
          ...base,
          x: narrow ? (col - (count - 1) / 2) * 116 : (i - 3) * 114,
          y: narrow ? (row - 1) * 86 : 0,
          aria: odd ? `Button ${i + 1}, a different colour` : `Button ${i + 1}`,
          tone: odd ? ('odd' as const) : undefined,
        }
      }),
      hint: 'Press any one. Do not think about it.',
    }),
    press: ({ roll }, id) =>
      id === roll % 7
        ? done('You chose the odd one', 'one in seven, and your eye went there')
        : done('You resisted', 'but you saw the odd one first, right?'),
  },
  {
    name: 'Goal-gradient effect',
    statement: 'People speed up as the finish gets closer.',
    tease: 'Press it, then keep pressing.',
    scene: ({ times }, narrow) => ({
      pieces: [
        { x: 0, y: 0, w: narrow ? 320 : 400, h: 100, label: `${TAPS - times.length} to go`, size: 30, fill: times.length / TAPS },
      ],
      hint: 'Fill it up. Press ten times.',
    }),
    press: (play, _, at) => {
      const times = [...play.times, at]
      if (times.length < TAPS) return { times }
      const [first, last] = [times[4] - times[0], times[9] - times[5]]
      return done(
        `${secs(first)} → ${secs(last)}`,
        last < first ? 'first five presses, last five' : 'first five, last five: steady hands',
      )
    },
  },
  {
    name: 'Jakob’s law',
    statement: 'People expect your site to work like all the others they use.',
    tease: 'Press it, then close it.',
    scene: ({ step }, narrow) => {
      const [w, h] = (narrow ? [[240, 120], [290, 210], [344, 320]] : [[300, 130], [450, 220], [640, 330]])[step - 1]
      return {
        pieces: [
          { x: 0, y: 0, w, h, label: news[step - 1], size: narrow ? [22, 28, 32][step - 1] : [26, 36, 50][step - 1] },
          { x: w / 2 - 12, y: 12 - h / 2, w: 48, h: 48, label: '✕', aria: 'Close', tone: 'odd', size: 20 },
        ],
        hint: ['Close it.', 'That is not what ✕ does. Try again.', 'Once more.'][step - 1],
      }
    },
    press: (play, id) =>
      id !== 1 ? 'no' : play.step < 3 ? next(play) : done('✕ means close', 'you learned that on other sites'),
  },
  {
    name: 'Peak–end rule',
    statement: 'People judge an experience by its peak and its end.',
    tease: 'Press it, and wait for it.',
    scene: ({ step }, narrow) => {
      const box = { x: 0, y: 0, w: narrow ? 270 : 300, h: 92, size: 26 }
      if (step <= 3)
        return {
          pieces: [{ ...box, tone: 'dull', fill: step * 0.3, label: ['Please wait', 'Still waiting', 'Almost'][step - 1] }],
          hint: 'A dull wait…',
          wait: 1000,
        }
      const wide = step === 5
      return {
        pieces: [
          { ...box, label: 'Ta-da!', size: 38, w: narrow ? 190 : 300, h: 110 },
          ...Array.from({ length: 8 }, (_, i): Piece => {
            const turn = ((i + (wide ? 0.5 : 0)) / 8) * Math.PI * 2
            const size = wide ? (i % 2 ? 34 : 58) : 40
            const [rx, ry] = narrow ? [wide ? 145 : 120, wide ? 190 : 150] : [wide ? 330 : 240, wide ? 175 : 140]
            return { x: Math.cos(turn) * rx, y: Math.sin(turn) * ry, w: size, h: size, tone: i % 2 ? undefined : 'odd', aria: 'Confetti' }
          }),
        ],
        hint: '…and a good ending.',
        wait: wide ? 1300 : 420,
      }
    },
    press: () => ({}),
    timer: (play) => (play.step < 5 ? next(play) : done('Worth the wait?', 'you will remember the end, not the wait')),
  },
]

export const PIECES = 9

export interface State {
  law: number
  play: Play
  seen: boolean[]
  /** The last piece that refused a press. The count tells two refusals apart. */
  refused: { id: number; count: number }
}

export type Event =
  | { type: 'press'; id: number; at: number }
  | { type: 'timer'; at: number }
  | { type: 'go'; law: number }

const rest: Play = { step: 0, since: 0, times: [], extra: 0, roll: 0, result: null }

export const start: State = {
  law: 0,
  play: rest,
  seen: laws.map(() => false),
  refused: { id: 0, count: 0 },
}

export function reduce(state: State, event: Event): State {
  const { play } = state
  const law = laws[state.law]
  const go = (to: number): State => ({ ...state, law: (to + laws.length) % laws.length, play: rest })
  if (event.type === 'go') return go(event.law)

  if (event.type === 'press') {
    if (play.result) return go(state.law + 1)
    if (play.step === 0)
      return { ...state, play: { ...rest, step: 1, since: event.at, roll: Math.floor(event.at) % 63 } }
  }
  const move = event.type === 'timer' ? (law.timer?.(play) ?? {}) : law.press(play, event.id, event.at)
  if (move === 'no')
    return event.type === 'press'
      ? { ...state, refused: { id: event.id, count: state.refused.count + 1 } }
      : state
  const moved = move.step !== undefined && move.step !== play.step
  return {
    ...state,
    play: { ...play, ...move, since: moved ? event.at : play.since },
    seen: move.result ? state.seen.map((s, i) => s || i === state.law) : state.seen,
  }
}

/** What the button looks like right now. */
export function sceneOf({ law, play, seen }: State, narrow: boolean): Scene {
  const { name, statement, tease, scene } = laws[law]
  if (play.result)
    return {
      pieces: [{ x: 0, y: 0, w: narrow ? 344 : 470, h: narrow ? 116 : 132, size: narrow ? 28 : 40, ...play.result }],
      hint: statement,
    }
  if (play.step === 0)
    return {
      pieces: [{ x: 0, y: 0, w: narrow ? 336 : 470, h: narrow ? 104 : 120, label: name, size: narrow ? 28 : 38 }],
      hint: seen.every(Boolean) ? `All eight done. ${tease}` : tease,
    }
  return scene(play, narrow)
}
