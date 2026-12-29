/** All angles are in degrees, clockwise from 12 o'clock. The origin is the dial centre. */

export const STAGE = 600
export const DISC_RADIUS = 91
export const ACTION_INNER = 206
export const ACTION_OUTER = 252
/** Up to three actions get a comfortable width each; more share the same arc. */
export const actionSpan = (count: number) => Math.min(30, 90 / Math.max(count, 1))

const DEAD_ZONE = 84
const ACTIONS_OPEN_AT = 204
const ACTIONS_CLOSE_AT = 190
const REACH = 340

const RAD = Math.PI / 180

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
/** Shortest signed difference, in -180…180. */
export const angleDelta = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180

export const polar = (radius: number, angle: number): [number, number] => [
  radius * Math.sin(angle * RAD),
  -radius * Math.cos(angle * RAD),
]
export const toAngle = (x: number, y: number) => (Math.atan2(x, -y) / RAD + 360) % 360

/** Samples a curve given at evenly spaced stops over 0…1. */
const sample = (stops: number[], t: number) => {
  const p = clamp(t) * (stops.length - 1)
  const i = Math.min(Math.floor(p), stops.length - 2)
  return lerp(stops[i], stops[i + 1], p - i)
}

// Stops run from the active wedge (0) to the opposite side of the dial (1).
const WIDTH = [92, 64, 38, 23, 18]
const OUTER = [199, 187, 174, 161, 160]
const INNER = [101, 104, 110, 114, 114]
const IDLE_OUTER = 174
const IDLE_INNER = 108

export interface Layout {
  /** Leading edge of each wedge. Wedge i ends where wedge i + 1 starts. */
  edges: number[]
  inner: number[]
  outer: number[]
}

export const restCentre = (index: number, count: number) => ((index + 0.5) * 360) / count

/** The fisheye: the active wedge swells around its resting centre and the rest compress. */
export function layout(count: number, active: number | null): Layout {
  if (active === null) {
    return {
      edges: Array.from({ length: count }, (_, i) => (i * 360) / count),
      inner: Array(count).fill(IDLE_INNER),
      outer: Array(count).fill(IDLE_OUTER),
    }
  }
  const distance = (i: number) => {
    const d = Math.abs(i - active)
    return Math.min(d, count - d) / (count / 2)
  }
  const raw = Array.from({ length: count }, (_, i) => sample(WIDTH, distance(i)))
  const total = raw.reduce((a, b) => a + b, 0)
  // Past eight tools a full swell would push wedges out from under the pointer, so ease it off.
  const even = clamp((count - 8) * 0.1, 0, 0.6)
  const widths = raw.map((w) => lerp((w * 360) / total, 360 / count, even))

  const edges: number[] = Array(count)
  let angle = restCentre(active, count) - widths[active] / 2
  for (let k = 0; k < count; k++) {
    const i = (active + k) % count
    // Wedges that wrap past the last index stay in their own turn, so springs take the short way.
    edges[i] = active + k >= count ? angle - 360 : angle
    angle += widths[i]
  }
  return {
    edges,
    inner: raw.map((_, i) => sample(INNER, distance(i))),
    outer: raw.map((_, i) => sample(OUTER, distance(i))),
  }
}

/** An annular wedge with parallel gaps and rounded corners, as an SVG path. */
export function wedgePath(
  start: number,
  end: number,
  inner: number,
  outer: number,
  gap = 7,
  corner = 18,
): string {
  const inset = (r: number) => Math.asin(clamp(gap / 2 / r)) / RAD
  const thickness = Math.max(outer - inner, 0.5)
  const o0 = start + inset(outer)
  const o1 = Math.max(end - inset(outer), o0 + 0.2)
  const i0 = start + inset(inner)
  const i1 = Math.max(end - inset(inner), i0 + 0.2)
  const co = Math.min(corner, thickness * 0.45, (o1 - o0) * RAD * outer * 0.42)
  const ci = Math.min(corner * 0.85, thickness * 0.45, (i1 - i0) * RAD * inner * 0.42)
  const ao = co / outer / RAD
  const ai = ci / inner / RAD
  const p = (r: number, a: number) => polar(r, a).map((n) => n.toFixed(2)).join(' ')
  // A side point at radius r keeps the same parallel gap.
  const side = (r: number, edge: 0 | 1) => p(r, edge ? end - inset(r) : start + inset(r))
  const large = (a: number) => (a > 180 ? 1 : 0)
  return (
    `M${p(outer, o0 + ao)}` +
    `A${outer.toFixed(2)} ${outer.toFixed(2)} 0 ${large(o1 - o0 - 2 * ao)} 1 ${p(outer, o1 - ao)}` +
    `Q${p(outer, o1)} ${side(outer - co, 1)}` +
    `L${side(inner + ci, 1)}` +
    `Q${p(inner, i1)} ${p(inner, i1 - ai)}` +
    `A${inner.toFixed(2)} ${inner.toFixed(2)} 0 ${large(i1 - i0 - 2 * ai)} 0 ${p(inner, i0 + ai)}` +
    `Q${p(inner, i0)} ${side(inner + ci, 0)}` +
    `L${side(outer - co, 0)}` +
    `Q${p(outer, o0)} ${p(outer, o0 + ao)}Z`
  )
}

/** Text that would read upside down runs the other way round the arc. */
export const isFlipped = (angle: number) => {
  const a = ((angle % 360) + 360) % 360
  return a > 90 && a < 270
}

/** Baseline for text centred on `angle` at the middle of a band. */
export function labelArc(radius: number, angle: number, capHeight: number): string {
  const flip = isFlipped(angle)
  const r = flip ? radius + capHeight / 2 : radius - capHeight / 2
  const reach = flip ? -80 : 80
  const [x0, y0] = polar(r, angle - reach)
  const [x1, y1] = polar(r, angle + reach)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r.toFixed(2)} ${r.toFixed(2)} 0 0 ${flip ? 0 : 1} ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

export interface Hit {
  tool: number | null
  action: number | null
}

/**
 * Direction picks a tool; distance reaches its actions. `prev` adds hysteresis at the borders.
 * `pinned` means the previous tool's actions are already on show.
 */
export function hitTest(
  x: number,
  y: number,
  actionCounts: number[],
  prev: Hit,
  pinned = false,
): Hit {
  const count = actionCounts.length
  const r = Math.hypot(x, y)
  if (r < DEAD_ZONE || r > REACH) return { tool: null, action: null }
  const angle = toAngle(x, y)

  let tool: number | null = null
  const inRing = prev.action !== null ? r > ACTIONS_CLOSE_AT : pinned && r > ACTIONS_OPEN_AT
  if (prev.tool !== null && inRing) {
    const half = (actionCounts[prev.tool] * actionSpan(actionCounts[prev.tool])) / 2
    if (Math.abs(angleDelta(angle, restCentre(prev.tool, count))) < half + 12) tool = prev.tool
  }
  if (tool === null) {
    const { edges } = layout(count, prev.tool)
    for (let i = 0; i < count; i++) {
      const end = i + 1 < count ? edges[i + 1] : edges[0] + 360
      if ((((angle - edges[i]) % 360) + 360) % 360 < end - edges[i]) tool = i
    }
  }
  if (tool === null) return { tool: null, action: null }

  const n = actionCounts[tool]
  const threshold = prev.tool === tool && prev.action !== null ? ACTIONS_CLOSE_AT : ACTIONS_OPEN_AT
  if (!n || r < threshold) return { tool, action: null }
  const offset = angleDelta(angle, restCentre(tool, count)) / actionSpan(n) + n / 2
  return { tool, action: clamp(Math.floor(offset), 0, n - 1) }
}
