import { clamp, lerp } from '../radial-dial/geometry'

/** Origin at the centre of the stage. The process runs left to right. */
export interface Spec {
  width: number
  height: number
  disc: number
  hub: number
  gap: number
  /** Half the height of a fully opened diamond. */
  reach: number
  /** Width of the active half compared with the others. */
  swell: number
  font: number
}

export const WIDE: Spec = { width: 900, height: 500, disc: 80, hub: 17, gap: 8, reach: 200, swell: 2.4, font: 17 }
export const NARROW: Spec = { width: 372, height: 470, disc: 41, hub: 8, gap: 5, reach: 190, swell: 5, font: 14.5 }

export const LANES = 5
const HOT = 0.31

export interface Hit {
  phase: number | null
  lane: number | null
}

export interface Fan {
  /** Side nearest the point it fans out from, and side at the widest part of the diamond. */
  near: number
  far: number
}

export interface Layout {
  disc: number
  fans: Fan[]
  /** Half height of each diamond. */
  heights: number[]
}

export const pullOf = (spec: Spec, y: number) => clamp(Math.abs(y) / (spec.reach * 0.6))

/** The active half swells sideways, and its diamond opens as the pointer pulls away. */
export function layout(spec: Spec, phase: number | null, pull = 0): Layout {
  const free = spec.width - 2 * spec.disc - 4 * spec.hub - 6 * spec.gap
  const weights = [0, 1, 2, 3].map((i) => (i === phase ? spec.swell : 1))
  const unit = free / weights.reduce((a, b) => a + b, 0)
  let x = -spec.width / 2 + 2 * spec.hub + spec.gap
  let disc = 0
  const spans = weights.map((w, i) => {
    if (i === 2) {
      disc = x + spec.disc
      x += 2 * spec.disc + spec.gap
    }
    const start = x
    x += w * unit + spec.gap
    return [start, start + w * unit]
  })
  return {
    disc,
    // Halves 0 and 2 open towards the right, 1 and 3 close towards it.
    fans: spans.map(([a, b], i) => (i % 2 ? { near: b, far: a } : { near: a, far: b })),
    heights: [0, 1].map((d) =>
      phase === null
        ? spec.reach * 0.62
        : d === phase >> 1
          ? spec.reach * lerp(0.76, 1, pull)
          : spec.reach * 0.42,
    ),
  }
}

/** The point a fan spreads from: just inside the hub or disc it touches. */
export const vertex = (spec: Spec, i: number, disc: number) =>
  i === 0
    ? -spec.width / 2 + spec.hub
    : i === 3
      ? spec.width / 2 - spec.hub
      : disc + (i === 1 ? -1 : 1) * spec.disc * 0.35

/** Slat borders across a fan, from -1 at the top to 1 at the bottom. The hot slat swells in place. */
export function lanes(hot: number | null): number[] {
  const rest = (k: number) => -1 + (2 * k) / LANES
  if (hot === null) return Array.from({ length: LANES + 1 }, (_, k) => rest(k))
  const centre = rest(hot) + 1 / LANES
  const top = centre - HOT
  const bottom = centre + HOT
  return Array.from({ length: LANES + 1 }, (_, k) =>
    k <= hot
      ? hot === 0
        ? top
        : lerp(-1, top, k / hot)
      : hot === LANES - 1
        ? bottom
        : lerp(bottom, 1, (k - hot - 1) / (LANES - 1 - hot)),
  )
}

/** Left to right picks a phase; up and down picks a method. `prev` keeps borders from flickering. */
export function hitTest(spec: Spec, x: number, y: number, prev: Hit): Hit {
  if (Math.abs(y) > spec.reach + 46 || Math.abs(x) > spec.width / 2 + 30)
    return { phase: null, lane: null }
  const pull = pullOf(spec, y)
  const before = layout(spec, prev.phase, pull)
  if (Math.abs(x - before.disc) < spec.disc) return prev
  let phase = x < before.disc ? 0 : 3
  before.fans.forEach(({ near, far }, i) => {
    if (Math.abs(x - (near + far) / 2) <= Math.abs(far - near) / 2 + spec.gap / 2) phase = i
  })

  const after = layout(spec, phase, pull)
  const v = vertex(spec, phase, after.disc)
  const spread = Math.max(Math.abs((x - v) / (after.fans[phase].far - v)), 0.1)
  const ratio = clamp(y / (after.heights[phase >> 1] * spread), -1, 1)
  const borders = lanes(phase === prev.phase ? prev.lane : null)
  let lane = 0
  for (let k = 1; k < LANES; k++) if (ratio >= borders[k]) lane = k
  return { phase, lane }
}

/** A four-sided shape with rounded corners, as an SVG path. */
export function roundedQuad(points: [number, number][], radius: number): string {
  const f = (n: number) => n.toFixed(2)
  const n = points.length
  return (
    points
      .map((p, i) => {
        const from = points[(i + n - 1) % n]
        const to = points[(i + 1) % n]
        const a = Math.hypot(from[0] - p[0], from[1] - p[1]) || 1
        const b = Math.hypot(to[0] - p[0], to[1] - p[1]) || 1
        const r = Math.min(radius, a * 0.45, b * 0.45)
        const at = (q: [number, number], d: number) =>
          `${f(p[0] + ((q[0] - p[0]) * r) / d)} ${f(p[1] + ((q[1] - p[1]) * r) / d)}`
        return `${i ? 'L' : 'M'}${at(from, a)}Q${f(p[0])} ${f(p[1])} ${at(to, b)}`
      })
      .join('') + 'Z'
  )
}
