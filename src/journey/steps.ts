export interface Step {
  name: string
  /** Where it starts, from -1 (furious) to 1 (delighted). */
  feeling: number
  fix: string
  win: string
}

/** Buying something online. Edit this to tell another journey. */
export const steps: Step[] = [
  {
    name: 'Search',
    feeling: 0.4,
    fix: 'Show results first, filters second.',
    win: 'They found it in seconds.',
  },
  {
    name: 'Compare',
    feeling: -0.15,
    fix: 'Put the differences side by side.',
    win: 'The right choice was obvious.',
  },
  {
    name: 'Sign up',
    feeling: -0.9,
    fix: 'Let people buy as a guest.',
    win: 'One tap and they were in.',
  },
  {
    name: 'Pay',
    feeling: -0.4,
    fix: 'Show the full price from the start.',
    win: 'No surprises at the end.',
  },
  {
    name: 'Wait',
    feeling: 0.1,
    fix: 'Tell them where the parcel is.',
    win: 'They always knew when it would come.',
  },
  {
    name: 'Unbox',
    feeling: 0.9,
    fix: 'Make the first minute easy.',
    win: 'They told a friend about it.',
  },
]
