import {
  ACTION_INNER,
  ACTION_OUTER,
  DISC_RADIUS,
  STAGE,
  actionSpan,
  angleDelta,
  clamp,
  isFlipped,
  labelArc,
  layout,
  lerp,
  polar,
  restCentre,
  smooth,
  toAngle,
  wedgePath,
} from './geometry'
import { Spring, type SpringConfig } from './spring'

const SHAPE: SpringConfig = { stiffness: 420, damping: 33 }
const POP: SpringConfig = { stiffness: 380, damping: 25 }
const FADE: SpringConfig = { stiffness: 700, damping: 53 }
const ENTER: SpringConfig = { stiffness: 300, damping: 25 }
const LEAVE: SpringConfig = { stiffness: 620, damping: 50 }
const WHEEL: SpringConfig = { stiffness: 230, damping: 25 }
const DRIFT: SpringConfig = { stiffness: 120, damping: 20 }

const PILL = { width: 276, height: 72 }
const ENTER_STAGGER = 0.032
const TICKS_PER_TOOL = 9
const ICON = 21
const ICON_GAP = 9

/** Colour stops around the edge of the active wedge, from 0 to 1. The ends should match. */
export type Rim = [stop: number, colour: string][]

/** Two warm-to-cool passes with quiet stretches between. */
const RIM: Rim = [
  [0, 'rgba(255,106,19,1)'],
  [0.09, 'rgba(255,178,46,1)'],
  [0.17, 'rgba(255,240,214,.55)'],
  [0.27, 'rgba(56,189,248,1)'],
  [0.36, 'rgba(56,189,248,.18)'],
  [0.47, 'rgba(255,106,19,.95)'],
  [0.56, 'rgba(255,184,60,1)'],
  [0.62, 'rgba(255,255,255,.12)'],
  [0.7, 'rgba(47,91,255,1)'],
  [0.8, 'rgba(120,205,255,.4)'],
  [0.91, 'rgba(56,189,248,.95)'],
  [1, 'rgba(255,106,19,1)'],
]

export interface EngineState {
  open: boolean
  tool: number | null
  action: number | null
  /** Keeps the actions of the highlighted tool on show, even before the pointer reaches them. */
  pinned: boolean
  /** Position of the current readout on the centre wheel. */
  wheel: number
}

interface Wedge {
  base: SVGPathElement
  lit: SVGGElement
  litPath: SVGPathElement
  label: SVGTextElement
  arc: SVGPathElement
  group: SVGGElement
}

interface ActionWedge extends Wedge {
  on: Spring
  baseLabel: SVGTextElement
}

interface ToolWedge extends Wedge {
  icon: SVGGElement
  litIcon: SVGGElement
  edge: Spring
  inner: Spring
  outer: Spring
  on: Spring
  reveal: Spring
  enter: Spring
  enterAt: number
  ring: Spring
  hot: number
  actions: ActionWedge[]
}

const one = <T extends Element>(root: Element, selector: string) => {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`RadialDial: missing ${selector}`)
  return el
}

/**
 * Owns every moving part. React says what is selected; the engine springs towards it and
 * writes to the DOM directly, so a frame costs no renders. It sleeps once all is at rest.
 */
export class DialEngine {
  private state: EngineState = { open: false, tool: null, action: null, pinned: false, wheel: 0 }
  private tools: ToolWedge[]
  private springs: Spring[] = []
  /** Springs that move things, as opposed to fading them. Reduced motion skips these. */
  private moving = new Set<Spring>()

  private body: HTMLElement
  private core: HTMLElement
  private shell: HTMLElement
  private pill: HTMLElement
  private readouts: HTMLElement
  private glow: CanvasRenderingContext2D
  private line: CanvasRenderingContext2D

  private width = this.spring(PILL.width, POP, true)
  private height = this.spring(PILL.height, POP, true)
  private opened = this.spring(0, FADE)
  private wheel = this.spring(0, WHEEL, true)
  private leanX = this.spring(0, DRIFT, true)
  private leanY = this.spring(0, DRIFT, true)
  private phase = this.spring(0, DRIFT, true)

  private pointer: { x: number; y: number } | null = null
  private time = 0
  private last = 0
  private frame = 0
  private pixels = 0
  private scale = 1
  /** Enlarges text as the dial shrinks, so it stays readable on a phone. */
  private type = 1
  private tick = '#888'
  private tickHot = '#1f7fb5'
  private textWidths = new Map<Element, number>()
  private motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
  private teardown: () => void

  constructor(
    private root: HTMLElement,
    private colours: Rim = RIM,
  ) {
    this.body = one(root, '.rd-body')
    this.core = one(root, '.rd-core')
    this.shell = one(root, '.rd-shell')
    this.pill = one(root, '.rd-pill')
    this.readouts = one(root, '.rd-readouts')
    this.glow = one<HTMLCanvasElement>(root, '.rd-glow').getContext('2d')!
    this.line = one<HTMLCanvasElement>(root, '.rd-line').getContext('2d')!

    const groups = [...root.querySelectorAll('[data-tool]')]
    const idle = layout(groups.length, null)
    this.tools = groups.map((g, i) => ({
      ...this.wedge(root, `t${i}`),
      icon: one(g, '.rd-icon'),
      litIcon: one(root, `[data-lit="t${i}"] .rd-icon`),
      edge: this.spring(idle.edges[i], SHAPE, true),
      inner: this.spring(idle.inner[i], SHAPE, true),
      outer: this.spring(idle.outer[i], POP, true),
      on: this.spring(0, FADE),
      reveal: this.spring(0, SHAPE),
      enter: this.spring(0, ENTER, true),
      enterAt: Infinity,
      ring: this.spring(0, SHAPE, true),
      hot: 0,
      actions: [...root.querySelectorAll(`[data-action^="t${i}a"]`)].map((_, j) => ({
        ...this.wedge(root, `t${i}a${j}`),
        baseLabel: one(root, `[data-action="t${i}a${j}"] text`),
        on: this.spring(0, FADE),
      })),
    }))

    const resize = new ResizeObserver(() => this.resize())
    resize.observe(root)
    const retheme = () => this.readTheme()
    const themed = new MutationObserver(retheme)
    themed.observe(document.documentElement, { attributes: true })
    const dark = matchMedia('(prefers-color-scheme: dark)')
    dark.addEventListener('change', retheme)
    document.fonts?.ready.then(() => {
      this.textWidths.clear()
      this.wake()
    })
    this.teardown = () => {
      resize.disconnect()
      themed.disconnect()
      dark.removeEventListener('change', retheme)
    }
    this.resize()
    this.readTheme()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.teardown()
  }

  /** Converts a viewport point to dial units, measured from the centre. */
  locate(clientX: number, clientY: number) {
    const box = this.root.getBoundingClientRect()
    return {
      x: (clientX - box.left - box.width / 2) / this.scale,
      y: (clientY - box.top - box.height / 2) / this.scale,
    }
  }

  point(at: { x: number; y: number } | null) {
    this.pointer = at
    this.wake()
  }

  update(next: EngineState) {
    const prev = this.state
    this.state = next
    const { open, tool, action } = next
    const now = this.time

    if (open !== prev.open) {
      this.width.target = open ? DISC_RADIUS * 2 : PILL.width
      this.height.target = open ? DISC_RADIUS * 2 : PILL.height
      this.opened.target = open ? 1 : 0
      this.tools.forEach((t, i) => {
        t.enter.configure(open ? ENTER : LEAVE)
        t.enterAt = open ? now + 0.05 + i * ENTER_STAGGER : Infinity
        if (!open) t.enter.target = 0
      })
      if (!open) this.pointer = null
    }

    const shape = layout(this.tools.length, open ? tool : null)
    this.tools.forEach((t, i) => {
      const active = open && tool === i
      t.edge.target = shape.edges[i]
      t.inner.target = shape.inner[i]
      t.outer.target = shape.outer[i]
      t.on.target = t.reveal.target = active ? 1 : 0
      t.ring.target = active && (action !== null || next.pinned) ? 1 : 0
      if (active && action !== null) t.hot = action
      else if (active && tool !== prev.tool) t.hot = (t.actions.length - 1) / 2
      t.actions.forEach((a, j) => (a.on.target = active && action === j ? 1 : 0))
    })
    this.wheel.target = next.wheel
    this.wake()
  }

  /** A short outward kick, to confirm a choice while the dial stays open. */
  pulse(tool: number) {
    if (!this.motionQuery.matches) this.tools[tool].outer.velocity += 520
    this.wake()
  }

  private spring(initial: number, config: SpringConfig, moves = false) {
    const s = new Spring(initial, config)
    this.springs.push(s)
    if (moves) this.moving.add(s)
    return s
  }

  private wedge(root: Element, id: string): Wedge {
    const group = one<SVGGElement>(root, `[data-tool="${id}"], [data-action="${id}"]`)
    const lit = one<SVGGElement>(root, `[data-lit="${id}"]`)
    return {
      group,
      base: one(group, '.rd-wedge'),
      lit,
      litPath: one(lit, '.rd-wedge'),
      label: one(lit, 'text'),
      arc: one(lit, '.rd-arc'),
    }
  }

  private resize() {
    const width = this.root.clientWidth
    if (!width) return
    this.scale = width / STAGE
    this.type = clamp(0.85 / this.scale, 1, 1.32)
    this.textWidths.clear()
    this.root.style.setProperty('--rd-scale', String(this.scale))
    this.root.style.setProperty('--rd-type', this.type.toFixed(3))
    const pixels = Math.round(width * Math.min(devicePixelRatio || 1, 2.5))
    if (pixels !== this.pixels) {
      this.pixels = pixels
      for (const { canvas } of [this.glow, this.line]) canvas.width = canvas.height = pixels
    }
    this.wake()
  }

  /** Canvas cannot use CSS variables, so the tick colours are read when the theme changes. */
  private readTheme() {
    const line = getComputedStyle(this.line.canvas)
    this.tick = line.color
    this.tickHot = line.outlineColor
    this.wake()
  }

  private wake() {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.loop)
  }

  private loop = (now: number) => {
    // A long gap means the tab was hidden; carry on from where we were.
    const dt = clamp((now - this.last) / 1000, 0, 1 / 20)
    this.last = now
    this.time += dt
    const still = this.motionQuery.matches

    let waiting = false
    for (const t of this.tools) {
      if (t.enterAt === Infinity) continue
      if (still || this.time >= t.enterAt) {
        t.enter.target = 1
        t.enterAt = Infinity
      } else waiting = true
    }

    const { open, tool } = this.state
    const p = this.pointer
    const distance = p ? Math.hypot(p.x, p.y) : 0
    const lean = open && p && distance < 340 ? 0.034 : 0
    this.leanX.target = still ? 0 : (p?.x ?? 0) * lean
    this.leanY.target = still ? 0 : (p?.y ?? 0) * lean
    const heading = p ? toAngle(p.x, p.y) : tool !== null ? restCentre(tool, this.tools.length) : 0
    this.phase.target = this.phase.value + angleDelta(heading, this.phase.value)

    let moving = waiting
    for (const s of this.springs) {
      if (still && this.moving.has(s)) s.snap()
      else if (s.step(dt)) moving = true
    }

    this.draw(heading, still)

    // The rim keeps drifting while something is lit; otherwise the loop sleeps.
    const drifting = open && tool !== null && !still
    this.frame = moving || drifting ? requestAnimationFrame(this.loop) : 0
  }

  private draw(heading: number, still: boolean) {
    const { tools } = this
    const n = tools.length
    const open = clamp(this.opened.value)

    this.body.style.transform = `translate(${this.leanX.value.toFixed(2)}px,${this.leanY.value.toFixed(2)}px)`
    this.core.style.width = `${this.width.value.toFixed(2)}px`
    this.core.style.height = `${this.height.value.toFixed(2)}px`
    this.shell.style.opacity = String(1 - open)
    this.pill.style.opacity = String(clamp(1 - open * 1.8))
    this.pill.style.transform = `scale(${lerp(1, 0.86, open).toFixed(3)})`
    this.readouts.style.opacity = String(clamp(open * 1.8 - 0.8))
    for (const el of this.readouts.children as HTMLCollectionOf<HTMLElement>) {
      const offset = Number(el.dataset.slot) - this.wheel.value
      el.style.visibility = Math.abs(offset) < 0.98 ? 'visible' : 'hidden'
      el.style.transform = `rotate(${(offset * 62).toFixed(2)}deg)`
    }

    const px = this.pixels / STAGE
    for (const ctx of [this.glow, this.line]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, this.pixels, this.pixels)
      ctx.setTransform(px, 0, 0, px, this.pixels / 2, this.pixels / 2)
    }

    const turn = this.phase.value * 0.8 + (still ? 0 : this.time * 14)
    const outers: number[] = []
    const mids: number[] = []

    tools.forEach((t, i) => {
      const enter = t.enter.value
      const shown = clamp(enter * 1.3)
      const start = t.edge.value
      const end = i + 1 < n ? tools[i + 1].edge.value : tools[0].edge.value + 360
      const mid = (start + end) / 2
      const shrink = lerp(0.84, 1, enter)
      const inner = t.inner.value * shrink
      const outer = Math.max(inner + 2, lerp(inner, t.outer.value * shrink, 0.45 + 0.55 * enter))
      outers.push(outer)
      mids.push(mid)

      const visible = shown > 0.004
      t.group.style.display = t.lit.style.display = visible ? '' : 'none'
      if (!visible) return

      const d = wedgePath(start, end, inner, outer)
      const on = clamp(t.on.value)
      t.base.setAttribute('d', d)
      t.group.style.opacity = shown.toFixed(3)
      t.lit.style.opacity = (on * shown).toFixed(3)

      const radius = (inner + outer) / 2
      const reveal = clamp(t.reveal.value, 0, 1.1)
      const flip = isFlipped(mid)
      const direction = flip ? -1 : 1
      const perUnit = 180 / Math.PI / radius
      const text = this.measure(t.label)
      const iconAngle = mid - direction * ((text + ICON_GAP) / 2) * perUnit * reveal
      const [x, y] = polar(radius, iconAngle)
      const upright = angleDelta(flip ? iconAngle + 180 : iconAngle, 0)
      const size = clamp((outer - inner) / 78, 0.72, 1.08) * lerp(0.6, 1, clamp(enter))
      const place = `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(upright * reveal).toFixed(2)}) scale(${size.toFixed(3)})`
      t.icon.setAttribute('transform', place)

      if (on > 0.004) {
        t.litPath.setAttribute('d', d)
        t.litIcon.setAttribute('transform', place)
        const labelAngle = mid + direction * ((ICON + ICON_GAP) / 2) * perUnit
        t.arc.setAttribute('d', labelArc(radius, labelAngle, 13 * this.type))
        // The rim passes from the tool to whichever action the pointer reaches.
        const reached = this.state.pinned
          ? Math.max(0, ...t.actions.map((a) => clamp(a.on.value)))
          : clamp(t.ring.value)
        t.label.style.opacity = smooth((reveal - 0.45) / 0.5).toFixed(3)
        this.rim(d, radius, mid, on * shown * (1 - reached), turn)
      }
      this.drawActions(t, i, turn)
    })

    this.drawTicks(outers, mids, heading, open)
  }

  private drawActions(t: ToolWedge, index: number, turn: number) {
    const count = t.actions.length
    const centre = restCentre(index, this.tools.length)
    const span = actionSpan(count)
    t.actions.forEach((a, j) => {
      // The ring unfolds from the action under the pointer.
      const lag = Math.abs(j - t.hot) * 0.22
      const p = clamp((t.ring.value * (1 + lag) - lag) / 1, 0, 1.08)
      const visible = p > 0.004
      a.group.style.display = a.lit.style.display = visible ? '' : 'none'
      if (!visible) return
      const start = centre + (j - count / 2) * span
      const inner = lerp(ACTION_INNER - 26, ACTION_INNER, p)
      const outer = lerp(ACTION_INNER - 14, ACTION_OUTER, p)
      const mid = start + span / 2
      const d = wedgePath(start, start + span, inner, outer, 6, 14)
      const on = clamp(a.on.value)
      const fade = smooth(p * 1.2)
      a.base.setAttribute('d', d)
      a.group.style.opacity = fade.toFixed(3)
      a.arc.setAttribute('d', labelArc((inner + outer) / 2, mid, 11.5 * this.type))
      a.lit.style.opacity = (on * fade).toFixed(3)
      if (on > 0.004) {
        a.litPath.setAttribute('d', d)
        this.rim(d, (inner + outer) / 2, mid, on * fade, turn)
      }
    })
  }

  /** A soft halo behind the wedge and a hairline on its edge, sharing one conic gradient. */
  private rim(d: string, radius: number, angle: number, strength: number, turn: number) {
    if (strength < 0.01) return
    const [x, y] = polar(radius, angle)
    const path = new Path2D(d)
    const gradient = this.glow.createConicGradient((turn * Math.PI) / 180, x, y)
    for (const [stop, colour] of this.colours) gradient.addColorStop(stop, colour)
    for (const [ctx, width, alpha] of [
      [this.glow, 13, 1],
      [this.line, 1.9, 1],
    ] as const) {
      ctx.globalAlpha = strength * alpha
      ctx.strokeStyle = gradient
      ctx.lineWidth = width
      ctx.lineJoin = 'round'
      ctx.stroke(path)
      ctx.globalAlpha = 1
    }
  }

  private drawTicks(outers: number[], mids: number[], heading: number, open: number) {
    const { tools, line: ctx } = this
    const n = tools.length
    const lit = open * (this.pointer || this.state.tool !== null ? 1 : 0)
    ctx.lineCap = 'round'

    tools.forEach((t, i) => {
      const shown = clamp(t.enter.value * 1.3)
      if (shown < 0.01) return
      const start = t.edge.value
      const end = i + 1 < n ? tools[i + 1].edge.value : tools[0].edge.value + 360
      for (let k = 0; k < TICKS_PER_TOOL; k++) {
        const angle = lerp(start, end, k / TICKS_PER_TOOL)
        // Ease between neighbouring wedge heights so the track stays one smooth curve.
        const before = angle < mids[i] ? (i + n - 1) % n : i
        const after = (before + 1) % n
        const gap = angleDelta(mids[after], mids[before]) || 1
        const along = smooth(angleDelta(angle, mids[before]) / gap)
        let radius = lerp(outers[before], outers[after], along)
        tools.forEach((other, o) => {
          if (other.ring.value < 0.004 || !other.actions.length) return
          const half = (other.actions.length * actionSpan(other.actions.length)) / 2
          const off = Math.abs(angleDelta(angle, restCentre(o, n)))
          const lift = smooth((half + 9 - off) / 9) * other.ring.value
          radius = Math.max(radius, lerp(radius, ACTION_OUTER, lift))
        })

        const major = k % 3 === 0
        const near = Math.exp(-((angleDelta(angle, heading) / 3.2) ** 2)) * lit
        const from = radius + (major ? 15 : 17)
        const to = from + (major ? 10 : 6) + near * 5
        const [x0, y0] = polar(from, angle)
        const [x1, y1] = polar(to, angle)
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.lineWidth = major ? 1.25 : 1
        ctx.strokeStyle = this.tick
        ctx.globalAlpha = shown * (major ? 0.62 : 0.24) * (1 - near)
        ctx.stroke()
        if (near > 0.02) {
          ctx.strokeStyle = this.tickHot
          ctx.lineWidth = 1.7
          ctx.globalAlpha = shown * near
          ctx.stroke()
        }
      }
    })
    ctx.globalAlpha = 1
  }

  private measure(text: SVGTextElement) {
    let width = this.textWidths.get(text)
    if (!width) {
      width = text.getComputedTextLength()
      if (width) this.textWidths.set(text, width)
    }
    return width
  }
}
