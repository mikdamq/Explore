import { clamp } from '../radial-dial/geometry'

/** Origin at the centre of the stage. */
export interface Spec {
  width: number
  height: number
  /** Distance between two steps. */
  gap: number
  /** Where the string is tied, left and right. */
  end: number
  /** How far a face travels from the middle. */
  reach: number
  face: number
  weight: number
  /** From a step to the centre of the weight that hangs from it. */
  drop: number
}

export const WIDE: Spec = { width: 900, height: 516, gap: 140, end: 436, reach: 108, face: 23, weight: 54, drop: 90 }
export const NARROW: Spec = { width: 372, height: 450, gap: 56, end: 180, reach: 106, face: 20, weight: 41, drop: 74 }

export const stepX = (spec: Spec, i: number, count: number) => (i - (count - 1) / 2) * spec.gap

export const moodOf = (v: number) =>
  v < -0.6 ? 'furious' : v < -0.2 ? 'annoyed' : v <= 0.2 ? 'so-so' : v <= 0.6 ? 'pleased' : 'delighted'

/** Where the weight hangs, or which step the balloon lifts. */
export interface Verdict {
  good: boolean
  at: number
}

/** Gravity's opinion. The small margins stop it from flickering between near ties. */
export function judge(values: number[], prev?: Verdict): Verdict {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const good = prev?.good ? low >= 0 : low >= 0.1
  if (prev && prev.good === good) {
    const held = values[prev.at]
    if (good ? held >= high - 0.03 : held <= low + 0.03) return prev
  }
  return { good, at: values.indexOf(good ? high : low) }
}

/** A smooth curve through the points that never dips below or rises above its steps. */
export function curve(xs: number[], ys: number[]) {
  const n = xs.length
  const slopes = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]))
  const tangents = xs.map((_, i) => {
    if (i === 0) return slopes[0]
    if (i === n - 1) return slopes[n - 2]
    const [a, b] = [slopes[i - 1], slopes[i]]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (x: number) => {
    const at = clamp(x, xs[0], xs[n - 1])
    let i = 0
    while (i < n - 2 && at > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const t = (at - xs[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * tangents[i] +
      (3 * t2 - 2 * t3) * ys[i + 1] +
      (t3 - t2) * h * tangents[i + 1]
    )
  }
}

export const CELLS = 120
const SPEED = 300
const TICK = 1 / 480

/** A plucked string: waves run to both ends, bounce back and die out. */
export class Wave {
  readonly u = new Float32Array(CELLS + 1)
  private v = new Float32Array(CELLS + 1)
  private rest = 0
  moving = false

  /** `at` runs from 0 to 1 along the string; `size` is about the height of the first bump. */
  pluck(at: number, size: number) {
    for (let i = 1; i < CELLS; i++) this.v[i] += size * 66 * Math.exp(-(((i - at * CELLS) / 4) ** 2))
    this.moving = true
  }

  value(at: number) {
    const p = clamp(at) * CELLS
    const i = Math.min(Math.floor(p), CELLS - 1)
    return this.u[i] + (this.u[i + 1] - this.u[i]) * (p - i)
  }

  still() {
    this.u.fill(0)
    this.v.fill(0)
    this.moving = false
  }

  step(dt: number) {
    if (!this.moving) return
    const { u, v } = this
    for (this.rest += dt; this.rest >= TICK; this.rest -= TICK) {
      for (let i = 1; i < CELLS; i++)
        v[i] += (SPEED * SPEED * (u[i - 1] - 2 * u[i] + u[i + 1]) - 3 * v[i]) * TICK
      for (let i = 1; i < CELLS; i++) u[i] += v[i] * TICK
    }
    if (Math.max(...u.map(Math.abs)) < 0.04 && Math.max(...v.map(Math.abs)) < 3) this.still()
  }
}
