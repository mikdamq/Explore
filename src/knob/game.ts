import { contrast, greyFor, wash, type Rgb } from './contrast'

const DARK: Rgb = [10, 10, 11]
const WHITE: Rgb = [255, 255, 255]
const RED: Rgb = [255, 45, 51]

/** Highest contrast at the end of the knob. */
const TOP = 18

export interface Round {
  sample: string
  /** From 24, or 18.7 in bold, text counts as large and passes at 3. */
  size: number
  title: string
  ask: string
  lesson: string
  surface: Rgb
  /** The lowest contrast ratio that passes. */
  goal: number
  /** Where the knob stands at first, 0 to 1. */
  from: number
  /** A layer of white over everything, like sunlight on a screen. */
  veil?: number
  /** Runs from white to black instead of from faint to strong. */
  ends?: boolean
}

const at = (ratio: number) => Math.log(ratio) / Math.log(TOP)

export const rounds: Round[] = [
  {
    sample: 'Your parcel arrives on Monday before noon.',
    size: 18,
    title: 'Normal text.',
    ask: 'Turn the knob until it is just easy to read. Then press it.',
    lesson: 'Normal text needs at least 4.5 to 1.',
    surface: DARK,
    goal: 4.5,
    from: 0.06,
  },
  {
    sample: 'Sale',
    size: 76,
    title: 'A big headline.',
    ask: 'Big letters need less. Turn it down as far as it can go.',
    lesson: 'Large text passes at 3 to 1.',
    surface: DARK,
    goal: 3,
    from: 0.96,
  },
  {
    sample: 'Take one tablet every morning with water.',
    size: 17,
    title: 'Text for tired eyes.',
    ask: 'Some people see less than you. Give them more.',
    lesson: 'The stricter level asks for 7 to 1.',
    surface: DARK,
    goal: 7,
    from: 0.3,
  },
  {
    sample: 'name@ email.com',
    size: 21,
    title: 'Light grey on white. Very elegant.',
    ask: 'But can people read it? Fix it.',
    lesson: 'Elegant or not, it still needs 4.5 to 1.',
    surface: WHITE,
    goal: 4.5,
    from: at(1.7),
  },
  {
    sample: 'Gate B12 closes at 14:20',
    size: 20,
    title: 'Now you are out in the sun.',
    ask: 'This was 4.5 indoors. Turn it until it passes again.',
    lesson: 'The sun took 4.5 down to 3.1. Leave some room.',
    surface: DARK,
    goal: 4.5,
    from: at(4.5),
    veil: 0.28,
  },
  {
    sample: 'Add to basket',
    size: 17,
    title: 'A strong red.',
    ask: 'Which text reads best? Left is white, right is black.',
    lesson: 'White gets 3.7 on this red. Black gets 5.7.',
    surface: RED,
    goal: 4.5,
    from: 0,
    ends: true,
  },
]

/** Text colour at a knob position, before any sunlight. */
export function inkAt({ surface, ends }: Round, turn: number): Rgb {
  if (!ends) return greyFor(surface, TOP ** turn)
  const c = Math.round(255 * (1 - turn))
  return [c, c, c]
}

/** The contrast that reaches the eye. */
export function ratioAt(round: Round, turn: number) {
  const veil = round.veil ?? 0
  return contrast(wash(inkAt(round, turn), veil), wash(round.surface, veil))
}

/** The knob position where the text starts to pass. */
export function goalOf(round: Round) {
  if (round.ends) return 1
  let [low, high] = [0, 1]
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (ratioAt(round, mid) >= round.goal) high = mid
    else low = mid
  }
  return high
}

export type Verdict = 'faint' | 'hit' | 'safe'

export function judge(round: Round, turn: number): Verdict {
  const ratio = ratioAt(round, turn)
  if (ratio < round.goal) return 'faint'
  return round.ends || ratio <= round.goal * 1.25 ? 'hit' : 'safe'
}

/** Ratio in one decimal. A near miss is rounded down, so it never looks like a pass. */
export function say(ratio: number, goal: number) {
  const near = Math.round(ratio * 10) / 10
  return (ratio < goal && near >= goal ? near - 0.1 : near).toFixed(1)
}

export interface Stop {
  turn: number
  verdict: Verdict
}

export interface State {
  /** -1 is the cover, then the rounds, then the score. */
  round: number
  phase: 'aim' | 'shown' | 'done'
  stops: Stop[]
}

export type Event = { type: 'press'; turn: number } | { type: 'settle' }

export const start: State = { round: -1, phase: 'aim', stops: [] }

export function reduce(state: State, event: Event): State {
  const { round, phase, stops } = state
  if (event.type === 'settle') return phase === 'shown' ? { ...state, phase: 'done' } : state
  if (round >= rounds.length) return { ...start, round: 0 }
  if (round === -1 || phase === 'done') return { ...state, round: round + 1, phase: 'aim' }
  if (phase !== 'aim') return state
  const verdict = judge(rounds[round], event.turn)
  return {
    round,
    phase: verdict === 'hit' ? 'done' : 'shown',
    stops: [...stops, { turn: event.turn, verdict }],
  }
}

/** How close the eye came, and which way it leans. The last round is a choice, so it does not count here. */
export function summary(stops: Stop[]) {
  const misses = stops
    .map((s, i) => (rounds[i].ends ? null : Math.log(ratioAt(rounds[i], s.turn) / rounds[i].goal)))
    .filter((m) => m !== null)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const score = mean(misses.map((m) => Math.max(0, 1 - Math.abs(m) / Math.log(3))))
  const lean = mean(misses)
  return {
    label: `${Math.round(score * 100)}%`,
    note:
      score >= 0.85
        ? 'a very sharp eye'
        : lean < -0.1
          ? 'you stop too early'
          : lean > 0.1
            ? 'you play it safe'
            : 'close, but not steady',
  }
}

export function hintOf({ round, phase, stops }: State): [string, string] {
  if (round === -1) return ['How good is your eye for contrast?', 'Press it to find out.']
  if (round >= rounds.length) return ['Trust your eye, then check it.', 'Press to play again.']
  const r = rounds[round]
  if (phase === 'aim') return [r.title, r.ask]
  const stop = stops[round]
  if (phase === 'done') return [r.lesson, `${stop.verdict === 'hit' ? 'Sharp eye. ' : ''}Press the knob to go on.`]
  const ratio = say(ratioAt(r, stop.turn), r.goal)
  return stop.verdict === 'faint'
    ? [`You stopped at ${ratio}.`, 'Too faint. Watch where it passes.']
    : [`You stopped at ${ratio}.`, 'More than enough. It already passes here.']
}
