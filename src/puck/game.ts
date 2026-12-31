/** Which way a call can go: one axis at a time first, then both. */
export type Axes = 'y' | 'x' | 'both'

/** Left is easy, right is hard. Up matters, down does not. Zero means undecided. */
export interface Side {
  x: number
  y: number
}

export interface Call {
  name: string
  fact: string
  ask: string
  axes: Axes
  answer: Side
  verdict: string
  note: string
  lesson: string
}

/** Edit these to play with other ideas. The last four return in the final choice. */
export const calls: Call[] = [
  {
    name: 'Faster checkout',
    fact: 'Four in ten buyers give up here.',
    ask: 'Does it matter? Flick it up for yes, down for no.',
    axes: 'y',
    answer: { x: 0, y: -1 },
    verdict: 'It matters',
    note: 'that is impact',
    lesson: 'Impact is how much it changes for people.',
  },
  {
    name: 'Fix a\u00a0typo',
    fact: 'It takes five minutes.',
    ask: 'Is it hard? Flick it left for easy, right for hard.',
    axes: 'x',
    answer: { x: -1, y: 0 },
    verdict: 'It is easy',
    note: 'that is effort',
    lesson: 'Effort is how much work it takes.',
  },
  {
    name: 'Guest checkout',
    fact: 'Two days of work. Half of the buyers want it.',
    ask: 'Now both at once. Flick it to a corner.',
    axes: 'both',
    answer: { x: -1, y: -1 },
    verdict: 'Quick win',
    note: 'big impact, easy work',
    lesson: 'Do these first.',
  },
  {
    name: 'AI helper',
    fact: 'Six months of work. It could double sales.',
    ask: 'Flick it to its corner.',
    axes: 'both',
    answer: { x: 1, y: -1 },
    verdict: 'Big bet',
    note: 'big impact, hard work',
    lesson: 'Worth it, but plan it and split it up.',
  },
  {
    name: 'Dark mode',
    fact: 'One day of work. Three people asked for it.',
    ask: 'Flick it to its corner.',
    axes: 'both',
    answer: { x: -1, y: 1 },
    verdict: 'Filler',
    note: 'small impact, easy work',
    lesson: 'Save it for a quiet afternoon.',
  },
  {
    name: '3D logo',
    fact: 'Two months of work. The boss loves it.',
    ask: 'Flick it to its corner.',
    axes: 'both',
    answer: { x: 1, y: 1 },
    verdict: 'Skip',
    note: 'small impact, hard work',
    lesson: 'Say no, even to the boss.',
  },
]

export const corners = calls.filter((c) => c.axes === 'both')
export const ROUNDS = calls.length + 1

const replies: Record<string, string> = {
  'AI helper': 'That one takes six months. Try again.',
  'Dark mode': 'It fits, but hardly anyone will notice. Try again.',
  '3D logo': 'The boss is happy. The buyers are not. Try again.',
}

export interface State {
  /** -1 is the cover. 0 to 5 are the calls, 6 is the final choice, 7 the score. */
  round: number
  phase: 'aim' | 'wrong' | 'done'
  /** One entry per finished call: was the first try right? */
  score: boolean[]
  /** The puck stopped too close to the middle. */
  weak: boolean
  reply: string
}

export type Event =
  | { type: 'press' }
  | { type: 'land'; side: Side }
  | { type: 'corrected' }
  | { type: 'choose'; name: string }

export const start: State = { round: -1, phase: 'aim', score: [], weak: false, reply: '' }

export const isCall = (s: State) => s.round >= 0 && s.round < calls.length
export const isFinal = (s: State) => s.round === calls.length

export function reduce(state: State, event: Event): State {
  const { round, phase, score } = state
  const call = calls[round]
  switch (event.type) {
    case 'press':
      if (round > calls.length) return { ...start, round: 0 }
      if (round === -1 || phase === 'done') return { ...state, round: round + 1, phase: 'aim', weak: false }
      return state
    case 'land': {
      if (!call || phase !== 'aim') return state
      const { x, y } = event.side
      if ((call.axes !== 'y' && !x) || (call.axes !== 'x' && !y)) return { ...state, weak: true }
      const right =
        (call.axes === 'y' || x === call.answer.x) && (call.axes === 'x' || y === call.answer.y)
      return { ...state, phase: right ? 'done' : 'wrong', weak: false, score: [...score, right] }
    }
    case 'corrected':
      return phase === 'wrong' ? { ...state, phase: 'done' } : state
    case 'choose': {
      if (!isFinal(state)) return state
      const best = event.name === corners[0].name
      const first = score.length === calls.length ? [...score, best] : score
      return best
        ? { ...state, round: round + 1, score: first, reply: '' }
        : { ...state, score: first, reply: replies[event.name] }
    }
  }
}

/** The pill at the end. */
export function summary(score: boolean[]) {
  const right = score.filter(Boolean).length
  const fooled = !score[calls.findIndex((c) => c.name === '3D logo')]
  const note =
    right === ROUNDS
      ? 'every call right'
      : fooled
        ? 'the boss got you'
        : right >= 5
          ? 'a solid roadmap'
          : 'one more round?'
  return { label: `${right} of ${ROUNDS}`, note }
}

/** The two lines under the board. */
export function hintOf(state: State): [string, string] {
  const { round, phase, weak, reply, score } = state
  if (round === -1) return ['Seven quick calls. One puck.', 'Press it to play.']
  if (isFinal(state)) return ['You have one week.', reply || 'Press the one you build first.']
  if (round > calls.length) return ['Impact first, then effort. That is the whole trick.', 'Press to play again.']
  const { fact, ask, lesson } = calls[round]
  if (phase === 'wrong') return ['Look again.', fact]
  if (phase === 'done')
    return [lesson, `${score[round] ? 'Good call. ' : ''}Press the puck to go on.`]
  return [fact, weak ? 'Too close to call. Flick it harder.' : ask]
}
