import { angleDelta, clamp, lerp, smooth } from '../radial-dial/geometry'
import { Spring, type SpringConfig } from '../radial-dial/spring'
import { LANES, lanes, layout, pullOf, roundedQuad, vertex, type Spec } from './geometry'

const SHAPE: SpringConfig = { stiffness: 330, damping: 29 }
const OPEN: SpringConfig = { stiffness: 260, damping: 21 }
const POP: SpringConfig = { stiffness: 380, damping: 25 }
const FADE: SpringConfig = { stiffness: 700, damping: 53 }
const ENTER: SpringConfig = { stiffness: 210, damping: 19 }
const LEAVE: SpringConfig = { stiffness: 620, damping: 50 }
const WHEEL: SpringConfig = { stiffness: 230, damping: 25 }
const DRIFT: SpringConfig = { stiffness: 120, damping: 20 }

export const PILL = { width: 316, height: 72 }
const TICKS = 10

const RIM: [number, string][] = [
  [0, 'rgba(255,45,51,1)'],
  [0.12, 'rgba(255,150,146,1)'],
  [0.2, 'rgba(255,240,238,1)'],
  [0.32, 'rgba(255,45,51,.3)'],
  [0.45, 'rgba(255,45,51,1)'],
  [0.56, 'rgba(255,130,126,1)'],
  [0.65, 'rgba(255,255,255,1)'],
  [0.76, 'rgba(255,45,51,.3)'],
  [0.88, 'rgba(255,45,51,1)'],
  [1, 'rgba(255,45,51,1)'],
]

export interface EngineState {
  open: boolean
  phase: number | null
  lane: number | null
  /** Chosen method per phase. */
  picks: (number | null)[]
  wheel: number
}

interface Slat {
  group: SVGGElement
  shape: SVGPathElement
  label: SVGTextElement
  lit: SVGGElement
  litShape: SVGPathElement
  litLabel: SVGTextElement
  on: Spring
  kick: Spring
}

interface FanParts {
  near: Spring
  far: Spring
  enter: Spring
  enterAt: number
  reveal: Spring
  borders: Spring[]
  slats: Slat[]
  name: SVGTextElement
}

/** Springs the diamonds towards the current selection and writes straight to the DOM. */
export class DiamondEngine {
  private state: EngineState = {
    open: false,
    phase: null,
    lane: null,
    picks: [null, null, null, null],
    wheel: 0,
  }
  private springs: Spring[] = []
  private moving = new Set<Spring>()
  private fans: FanParts[]
  private heights: Spring[]
  private links: Spring[]
  private width = this.spring(PILL.width, POP, true, 0.05)
  private height = this.spring(PILL.height, POP, true, 0.05)
  private opened = this.spring(0, FADE)
  private disc = this.spring(0, SHAPE, true, 0.05)
  private wheel = this.spring(0, WHEEL, true)
  private leanX = this.spring(0, DRIFT, true, 0.02)
  private leanY = this.spring(0, DRIFT, true, 0.02)
  private turn = this.spring(0, DRIFT, true, 0.05)

  private body: HTMLElement
  private core: HTMLElement
  private shell: HTMLElement
  private pill: HTMLElement
  private readouts: HTMLElement
  private hubs: SVGGElement[]
  private glow: CanvasRenderingContext2D
  private line: CanvasRenderingContext2D
  private pointer: { x: number; y: number } | null = null
  private pull = 0
  private time = 0
  private last = 0
  private frame = 0
  private scale = 1
  private density = 1
  private tick = '#fff'
  private path = '#fff'
  private quiet = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver
  private themed: MutationObserver

  constructor(
    private root: HTMLElement,
    private spec: Spec,
  ) {
    const one = <T extends Element>(s: string) => root.querySelector<T>(s)!
    this.body = one('.rd-body')
    this.core = one('.rd-core')
    this.shell = one('.rd-shell')
    this.pill = one('.rd-pill')
    this.readouts = one('.rd-readouts')
    this.hubs = [...root.querySelectorAll<SVGGElement>('.dd-hub')]
    this.glow = one<HTMLCanvasElement>('.rd-glow').getContext('2d')!
    this.line = one<HTMLCanvasElement>('.rd-line').getContext('2d')!

    const idle = layout(spec, null)
    this.heights = idle.heights.map((h) => this.spring(h, OPEN, true, 0.05))
    this.links = [0, 1].map(() => this.spring(0, FADE))
    this.fans = idle.fans.map((fan, i) => ({
      near: this.spring(fan.near, SHAPE, true, 0.05),
      far: this.spring(fan.far, SHAPE, true, 0.05),
      enter: this.spring(0, ENTER, true),
      enterAt: Infinity,
      reveal: this.spring(0, FADE),
      borders: lanes(null).map((b) => this.spring(b, POP, true)),
      name: one<SVGTextElement>(`[data-name="${i}"]`),
      slats: Array.from({ length: LANES }, (_, j) => {
        const group = one<SVGGElement>(`[data-slat="${i}-${j}"]`)
        const lit = one<SVGGElement>(`[data-lit="${i}-${j}"]`)
        return {
          group,
          shape: group.querySelector('path')!,
          label: group.querySelector('text')!,
          lit,
          litShape: lit.querySelector('path')!,
          litLabel: lit.querySelector('text')!,
          on: this.spring(0, FADE),
          kick: this.spring(0, POP, true),
        }
      }),
    }))

    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(root)
    this.themed = new MutationObserver(() => this.readTheme())
    this.themed.observe(document.documentElement, { attributes: true })
    this.resize()
    this.readTheme()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.observer.disconnect()
    this.themed.disconnect()
  }

  /** Viewport point to stage units, measured from the centre. */
  locate(x: number, y: number) {
    const box = this.root.getBoundingClientRect()
    return {
      x: (x - box.left - box.width / 2) / this.scale,
      y: (y - box.top - box.height / 2) / this.scale,
    }
  }

  get discAt() {
    return this.disc.target
  }

  point(at: { x: number; y: number } | null) {
    this.pointer = at
    this.pull = at ? pullOf(this.spec, at.y) : 0.7
    this.settle()
  }

  update(next: EngineState) {
    const prev = this.state
    this.state = next
    if (next.open !== prev.open) {
      const { open } = next
      this.width.target = open ? this.spec.disc * 2 : PILL.width
      this.height.target = open ? this.spec.disc * 2 : PILL.height
      this.opened.target = open ? 1 : 0
      this.fans.forEach((f, i) => {
        f.enter.configure(open ? ENTER : LEAVE)
        // The inner halves unfold from the disc first, then push the outer ones on.
        f.enterAt = open ? this.time + (i === 1 || i === 2 ? 0.05 : 0.17) : Infinity
        if (!open) f.enter.target = 0
      })
      if (!open) {
        this.pointer = null
        this.pull = 0
      }
    }
    this.wheel.target = next.wheel
    this.settle()
  }

  /** A short sideways kick along the slat, to confirm a pick. */
  kick(phase: number, lane: number) {
    if (!this.quiet.matches) this.fans[phase].slats[lane].kick.velocity = 230
    this.wake()
  }

  private settle() {
    const { open, phase, lane, picks } = this.state
    const at = open ? phase : null
    const shape = layout(this.spec, at, this.pull)
    this.disc.target = open ? shape.disc : 0
    this.heights.forEach((h, d) => (h.target = shape.heights[d]))
    this.fans.forEach((f, i) => {
      f.near.target = shape.fans[i].near
      f.far.target = shape.fans[i].far
      f.reveal.target = at === i ? 1 : 0
      lanes(at === i ? lane : null).forEach((b, k) => (f.borders[k].target = b))
      f.slats.forEach((s, j) => (s.on.target = at === i && lane === j ? 1 : 0))
    })
    this.links.forEach(
      (l, d) => (l.target = open && picks[d * 2] !== null && picks[d * 2 + 1] !== null ? 1 : 0),
    )
    this.wake()
  }

  private spring(initial: number, config: SpringConfig, moves = false, precision?: number) {
    const s = new Spring(initial, config, precision)
    this.springs.push(s)
    if (moves) this.moving.add(s)
    return s
  }

  private resize() {
    const width = this.root.clientWidth
    if (!width || this.frame === -1) return
    this.scale = width / this.spec.width
    this.root.style.setProperty('--rd-scale', String(this.scale))
    this.density = this.scale * Math.min(devicePixelRatio || 1, 2.5)
    for (const { canvas } of [this.glow, this.line]) {
      canvas.width = Math.round(this.spec.width * this.density)
      canvas.height = Math.round(this.spec.height * this.density)
    }
    this.wake()
  }

  private readTheme() {
    const line = getComputedStyle(this.line.canvas)
    this.tick = line.color
    this.path = line.outlineColor
    this.wake()
  }

  private wake() {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.loop)
  }

  private loop = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 0.05)
    this.last = now
    this.time += dt
    const still = this.quiet.matches

    let moving = false
    for (const f of this.fans) {
      if (f.enterAt === Infinity) continue
      if (still || this.time >= f.enterAt) {
        f.enter.target = 1
        f.enterAt = Infinity
      } else moving = true
    }

    const { open, phase, lane } = this.state
    const p = open && !still ? this.pointer : null
    this.leanX.target = p ? clamp(p.x * 0.012, -6, 6) : 0
    this.leanY.target = p ? clamp(p.y * 0.03, -7, 7) : 0
    if (p) {
      const heading = (Math.atan2(p.y, p.x) * 180) / Math.PI
      this.turn.target = this.turn.value + angleDelta(heading, this.turn.value)
    }
    for (const s of this.springs) {
      if (still && this.moving.has(s)) s.snap()
      else if (s.step(dt)) moving = true
    }

    this.draw(still)
    const drifting = open && phase !== null && lane !== null && !still
    this.frame = moving || drifting ? requestAnimationFrame(this.loop) : 0
  }

  private draw(still: boolean) {
    const { spec, glow, line } = this
    const open = clamp(this.opened.value)
    const disc = this.disc.value

    this.body.style.transform = `translate(${this.leanX.value.toFixed(2)}px,${this.leanY.value.toFixed(2)}px)`
    this.core.style.width = `${this.width.value.toFixed(2)}px`
    this.core.style.height = `${this.height.value.toFixed(2)}px`
    this.core.style.transform = `translateX(${disc.toFixed(2)}px)`
    this.shell.style.opacity = String(1 - open)
    this.pill.style.opacity = String(clamp(1 - open * 1.8))
    this.pill.style.transform = `scale(${lerp(1, 0.86, open).toFixed(3)})`
    this.readouts.style.opacity = String(clamp(open * 1.8 - 0.8))
    for (const el of this.readouts.children as HTMLCollectionOf<HTMLElement>) {
      const offset = Number(el.dataset.slot) - this.wheel.value
      el.style.visibility = Math.abs(offset) < 0.98 ? 'visible' : 'hidden'
      el.style.transform = `rotate(${(offset * 62).toFixed(2)}deg)`
    }

    for (const ctx of [glow, line]) {
      const { width, height } = ctx.canvas
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.setTransform(this.density, 0, 0, this.density, width / 2, height / 2)
    }

    const turn = this.turn.value * 0.6 + (still ? 0 : this.time * 16)
    this.fans.forEach((f, i) => this.drawFan(f, i, disc, turn))
    this.drawLinks()

    this.hubs.forEach((hub, h) => {
      const enter = this.fans[h ? 3 : 0].enter.value
      const x = lerp(disc, (h ? 1 : -1) * (spec.width / 2 - spec.hub), enter)
      hub.setAttribute('transform', `translate(${x.toFixed(2)} 0) scale(${clamp(enter, 0, 1.2).toFixed(3)})`)
    })
  }

  private drawFan(f: FanParts, i: number, disc: number, turn: number) {
    const { spec, state } = this
    const enter = f.enter.value
    const shown = clamp(enter * 1.4)
    const visible = shown > 0.004
    f.name.style.opacity = (shown * (state.phase === null && state.open ? 1 : 0)).toFixed(3)
    if (!visible) {
      for (const s of f.slats) s.group.style.display = s.lit.style.display = 'none'
      return
    }

    // Folded away, a fan is a thin bundle tucked behind the disc.
    const tip = lerp(disc, vertex(spec, i, disc), enter)
    const near = lerp(disc, f.near.value, enter)
    const far = lerp(disc, f.far.value, enter)
    const height = this.heights[i >> 1].value * Math.max(enter, 0.02)
    const spread = (x: number) => Math.abs((x - tip) / (far - tip || 1)) * height
    const side = far > near ? 1 : -1
    const reveal = clamp(f.reveal.value)
    const hn = spread(near)

    f.slats.forEach((s, j) => {
      s.group.style.display = ''
      const top = f.borders[j].value
      const bottom = f.borders[j + 1].value
      const push = s.kick.value * side
      const g = 2.6
      const inner = Math.min(g, ((bottom - top) * hn) / 3)
      const shape = roundedQuad(
        [
          [near + push, top * hn + inner],
          [far + push, top * height + g],
          [far + push, bottom * height - g],
          [near + push, bottom * hn - inner],
        ],
        11,
      )
      const middle = (top + bottom) / 2
      const slope = (Math.atan2(middle * height * side, Math.abs(far - tip)) * 180) / Math.PI
      const x = far + push - side * 15
      const y = middle * spread(far - side * 15)
      const place = `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${slope.toFixed(2)})`
      s.shape.setAttribute('d', shape)
      s.group.style.opacity = shown.toFixed(3)
      s.label.setAttribute('transform', place)
      s.label.style.opacity = smooth((reveal - 0.35) / 0.6).toFixed(3)

      const on = clamp(s.on.value)
      s.lit.style.display = on > 0.004 ? '' : 'none'
      if (on > 0.004) {
        s.lit.style.opacity = (on * shown).toFixed(3)
        s.litShape.setAttribute('d', shape)
        s.litLabel.setAttribute('transform', place)
        this.rim(shape, (near + far) / 2, middle * spread((near + far) / 2), on * shown, turn)
      }
    })

    const mid = (near + far) / 2
    f.name.setAttribute('x', mid.toFixed(2))
    f.name.setAttribute('y', (this.heights[i >> 1].value + 44).toFixed(2))
    this.drawTicks(near, far, spread, shown)
  }

  private rim(shape: string, x: number, y: number, strength: number, turn: number) {
    const path = new Path2D(shape)
    const gradient = this.glow.createConicGradient((turn * Math.PI) / 180, x, y)
    for (const [stop, colour] of RIM) gradient.addColorStop(stop, colour)
    // Stacked strokes give a soft glow at a fraction of the cost of blurring this wide a canvas.
    for (const [ctx, width, alpha] of [
      [this.glow, 30, 0.05],
      [this.glow, 25, 0.07],
      [this.glow, 20, 0.1],
      [this.glow, 15, 0.15],
      [this.glow, 10.5, 0.22],
      [this.glow, 6.5, 0.34],
      [this.line, 1.9, 1],
    ] as const) {
      ctx.globalAlpha = strength * alpha
      ctx.strokeStyle = gradient
      ctx.lineWidth = width
      ctx.lineJoin = 'round'
      ctx.stroke(path)
    }
  }

  /** Ticks follow the roofline and spread or crowd together with the slats. */
  private drawTicks(near: number, far: number, spread: (x: number) => number, shown: number) {
    const ctx = this.line
    const slope = (spread(far) - spread(near)) / (far - near || 1)
    const length = Math.hypot(slope, 1)
    const [nx, ny] = [slope / length, 1 / length]
    ctx.lineCap = 'round'
    for (let k = 0; k <= TICKS; k++) {
      const x = lerp(near, far, k / TICKS)
      const y = spread(x)
      const major = k % 5 === 0
      const close = this.pointer && this.state.open ? Math.exp(-(((x - this.pointer.x) / 9) ** 2)) : 0
      const from = major ? 13 : 15
      const to = from + (major ? 9 : 5) + close * 6
      for (const flip of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(x - nx * from, flip * (y + ny * from))
        ctx.lineTo(x - nx * to, flip * (y + ny * to))
        ctx.lineWidth = major ? 1.3 : 1
        ctx.strokeStyle = this.tick
        ctx.globalAlpha = shown * lerp(major ? 0.65 : 0.3, 1, close)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  /** Where both halves of a diamond have a pick, a bar joins them into one path. */
  private drawLinks() {
    const ctx = this.line
    this.links.forEach((l, d) => {
      const strength = clamp(l.value)
      const [a, b] = [this.state.picks[d * 2], this.state.picks[d * 2 + 1]]
      if (strength < 0.01 || a === null || b === null) return
      const [left, right] = [this.fans[d * 2], this.fans[d * 2 + 1]]
      const enter = Math.min(left.enter.value, right.enter.value)
      const height = this.heights[d].value * enter
      const middle = (f: FanParts, k: number) => ((f.borders[k].value + f.borders[k + 1].value) / 2) * height
      const x = lerp(this.disc.value, (left.far.value + right.far.value) / 2, enter)
      const from = middle(left, a)
      ctx.beginPath()
      ctx.moveTo(x, from)
      ctx.lineTo(x, lerp(from, middle(right, b), strength))
      ctx.lineWidth = Math.min(this.spec.gap + 1, 6)
      ctx.lineCap = 'round'
      ctx.strokeStyle = this.path
      ctx.globalAlpha = strength * clamp(enter)
      ctx.stroke()
      ctx.globalAlpha = 1
    })
  }
}
