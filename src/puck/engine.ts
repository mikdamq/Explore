import { clamp } from '../radial-dial/geometry'
import { Spring, type SpringConfig } from '../radial-dial/spring'
import type { Axes, Side } from './game'

export interface Spec {
  width: number
  height: number
  radius: number
  /** Where a puck comes to rest, from the middle. */
  spot: { x: number; y: number }
  pill: { w: number; h: number }
  verdict: { w: number; h: number }
}

export const WIDE: Spec = {
  width: 900,
  height: 500,
  radius: 66,
  spot: { x: 262, y: 128 },
  pill: { w: 470, h: 124 },
  verdict: { w: 330, h: 116 },
}
export const NARROW: Spec = {
  width: 372,
  height: 460,
  radius: 54,
  spot: { x: 84, y: 130 },
  pill: { w: 336, h: 108 },
  verdict: { w: 196, h: 100 },
}

/** Closer to a line than this, and the call is not made. */
const CLOSE = 30
const TRAIL = 12

const HOME: SpringConfig = { stiffness: 260, damping: 22 }
const GRIP: SpringConfig = { stiffness: 1400, damping: 60 }
const MAGNET: SpringConfig = { stiffness: 90, damping: 14 }
const SHAPE: SpringConfig = { stiffness: 340, damping: 22 }
const FADE: SpringConfig = { stiffness: 500, damping: 45 }
const SHAKE: SpringConfig = { stiffness: 1500, damping: 20 }

export type Pose =
  | { kind: 'pill' }
  | { kind: 'aim'; axes: Axes }
  | { kind: 'verdict'; side: Side; grown: boolean }
  | { kind: 'away' }

/** Moves one heavy puck: held, thrown, bouncing off the edges and pulled into place. */
export class PuckEngine {
  onLand?: (side: Side) => void
  private springs: Spring[] = []
  private x = this.spring(0, HOME, 0.05)
  private y = this.spring(0, HOME, 0.05)
  private w = this.spring(0, SHAPE, 0.05)
  private h = this.spring(0, SHAPE, 0.05)
  private show = this.spring(1, FADE)
  private press = this.spring(1, SHAPE)
  private shake = this.spring(0, SHAKE, 0.05)
  private squashX = this.spring(0, SHAPE)
  private squashY = this.spring(0, SHAPE)
  private pose: Pose = { kind: 'pill' }
  private mode: 'rest' | 'held' | 'free' | 'pulled' = 'rest'
  private flown = 0
  private aim: Side = { x: 0, y: 0 }
  private trail: { x: number; y: number }[] = []
  private dots: SVGCircleElement[]
  private ring: SVGCircleElement
  private rings = 1
  private signs: HTMLElement[]
  private scale = 1
  private last = 0
  private frame = 0
  private fresh = true
  private quiet = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver

  constructor(
    private stage: HTMLElement,
    private spec: Spec,
  ) {
    this.dots = [...stage.querySelectorAll<SVGCircleElement>('.pk-trail circle')]
    this.ring = stage.querySelector('.pk-ring')!
    this.signs = [...stage.querySelectorAll<HTMLElement>('[data-sign]')]
    const resize = () => {
      this.scale = stage.clientWidth / spec.width || 1
      stage.style.setProperty('--scale', String(this.scale))
    }
    this.observer = new ResizeObserver(resize)
    this.observer.observe(stage)
    resize()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.observer.disconnect()
  }

  locate(x: number, y: number) {
    const box = this.stage.getBoundingClientRect()
    return {
      x: (x - box.left - box.width / 2) / this.scale,
      y: (y - box.top - box.height / 2) / this.scale,
    }
  }

  get at() {
    return { x: this.x.value, y: this.y.value }
  }

  set(pose: Pose) {
    const { spec } = this
    const before = this.pose
    this.pose = pose
    const size =
      pose.kind === 'pill'
        ? spec.pill
        : pose.kind === 'verdict' && pose.grown
          ? spec.verdict
          : { w: spec.radius * 2, h: spec.radius * 2 }
    this.w.target = size.w
    this.h.target = size.h
    this.show.target = pose.kind === 'away' ? 0 : 1
    if (this.mode === 'rest' || pose.kind !== 'aim' || before.kind !== 'aim') {
      this.mode = 'rest'
      const spot = pose.kind === 'verdict' ? this.spot(pose.side) : { x: 0, y: 0 }
      this.pull(spot, pose.kind === 'verdict' ? MAGNET : HOME)
    }
    if (this.fresh) for (const s of this.springs) s.snap()
    this.fresh = false
    this.wake()
  }

  hold(x: number, y: number) {
    const { width, height, radius } = this.spec
    this.mode = 'held'
    this.pull(
      {
        x: clamp(x, radius - width / 2, width / 2 - radius),
        y: clamp(y, radius - height / 2, height / 2 - radius),
      },
      GRIP,
    )
    this.press.target = 1.07
    this.wake()
  }

  /** Lets go with a speed in stage units per second. */
  throw(vx: number, vy: number) {
    this.press.target = 1
    this.mode = 'free'
    this.flown = 0
    const top = 3200
    const speed = Math.hypot(vx, vy)
    const k = speed > top ? top / speed : 1
    this.x.velocity = vx * k
    this.y.velocity = vy * k
    if (this.quiet.matches) {
      this.x.value += vx * k * 0.25
      this.y.value += vy * k * 0.25
    }
    this.wake()
  }

  /** One push from the keyboard. The second push finishes a corner. */
  push(dx: number, dy: number) {
    if (this.pose.kind !== 'aim' || this.mode === 'pulled') return
    const { axes } = this.pose
    if (dx && axes !== 'y') this.aim.x = dx
    if (dy && axes !== 'x') this.aim.y = dy
    const ready = (axes === 'y' || this.aim.x) && (axes === 'x' || this.aim.y)
    const spot = this.spot(this.aim)
    this.mode = ready ? 'pulled' : 'rest'
    this.pull(ready ? spot : { x: spot.x * 0.4, y: spot.y * 0.4 }, MAGNET)
    this.wake()
  }

  refuse() {
    if (!this.quiet.matches) this.shake.velocity = 700
    this.wake()
  }

  /** A ring runs out from the puck. */
  cheer() {
    this.rings = 0
    this.ring.setAttribute('cx', String(this.x.value))
    this.ring.setAttribute('cy', String(this.y.value))
    if (!this.quiet.matches) this.press.velocity = 2.4
    this.wake()
  }

  private spot = ({ x, y }: Side) => ({ x: x * this.spec.spot.x, y: y * this.spec.spot.y })

  private pull(to: { x: number; y: number }, config: SpringConfig) {
    for (const [s, v] of [
      [this.x, to.x],
      [this.y, to.y],
    ] as const) {
      s.configure(config)
      s.target = v
    }
  }

  private spring(initial: number, config: SpringConfig, precision?: number) {
    const s = new Spring(initial, config, precision)
    this.springs.push(s)
    return s
  }

  private wake() {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.loop)
  }

  /** Slides with friction until it is slow, then the nearest place takes over. */
  private slide(dt: number, axes: Axes) {
    const { width, height, radius } = this.spec
    this.flown += dt
    const steps = Math.max(1, Math.ceil(dt / 0.004))
    for (let i = 0; i < steps; i++) {
      const h = dt / steps
      for (const [s, limit, squash] of [
        [this.x, width / 2 - radius, this.squashX],
        [this.y, height / 2 - radius, this.squashY],
      ] as const) {
        s.velocity *= Math.exp(-2.6 * h)
        s.value += s.velocity * h
        if (Math.abs(s.value) > limit) {
          s.value = Math.sign(s.value) * limit
          squash.velocity = -Math.min(Math.abs(s.velocity) / 160, 9)
          s.velocity *= -0.62
        }
        s.target = s.value
      }
    }
    if (Math.hypot(this.x.velocity, this.y.velocity) > 380 && this.flown < 1.4 && !this.quiet.matches) return
    const side = {
      x: axes === 'y' || Math.abs(this.x.value) < CLOSE ? 0 : Math.sign(this.x.value),
      y: axes === 'x' || Math.abs(this.y.value) < CLOSE ? 0 : Math.sign(this.y.value),
    }
    this.aim = side
    if ((axes !== 'y' && !side.x) || (axes !== 'x' && !side.y)) {
      this.mode = 'rest'
      this.pull({ x: 0, y: 0 }, HOME)
      this.aim = { x: 0, y: 0 }
      this.onLand?.(side)
      return
    }
    this.mode = 'pulled'
    this.pull(this.spot(side), MAGNET)
  }

  private loop = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 0.05)
    this.last = now
    const still = this.quiet.matches
    const { pose } = this
    let moving = false
    if (this.mode === 'free' && pose.kind === 'aim') {
      this.slide(dt, pose.axes)
      moving = true
    }
    for (const s of this.springs) {
      if (this.mode === 'free' && (s === this.x || s === this.y)) continue
      if (still) s.snap()
      else if (s.step(dt)) moving = true
    }
    if (this.mode === 'pulled') {
      const left = Math.hypot(this.x.target - this.x.value, this.y.target - this.y.value)
      if (left < 14 && Math.hypot(this.x.velocity, this.y.velocity) < 160) {
        this.mode = 'rest'
        const side = this.aim
        this.aim = { x: 0, y: 0 }
        this.onLand?.(side)
      }
      moving = true
    }
    if (this.rings < 1) {
      this.rings = still ? 1 : Math.min(1, this.rings + dt / 0.65)
      moving = true
    }
    this.trail.unshift({ x: this.x.value, y: this.y.value })
    this.trail.length = Math.min(this.trail.length, TRAIL)
    this.draw()
    this.frame = moving && this.frame !== -1 ? requestAnimationFrame(this.loop) : this.frame === -1 ? -1 : 0
  }

  private draw() {
    const { stage, spec } = this
    const [x, y] = [this.x.value, this.y.value]
    const w = Math.max(this.w.value, 10)
    const h = Math.max(this.h.value, 10)
    const set = (name: string, value: string) => stage.style.setProperty(name, value)
    set('--x', `${(x + this.shake.value).toFixed(2)}px`)
    set('--y', `${y.toFixed(2)}px`)
    set('--w', `${w.toFixed(2)}px`)
    set('--h', `${h.toFixed(2)}px`)
    set('--round', `${Math.min(w / 2, h / 2, spec.radius).toFixed(1)}px`)
    set('--show', clamp(this.show.value).toFixed(3))
    const [qx, qy] = [this.squashX.value, this.squashY.value]
    set('--sx', (this.press.value * (1 + qx - qy * 0.6)).toFixed(4))
    set('--sy', (this.press.value * (1 + qy - qx * 0.6)).toFixed(4))

    const flying = this.pose.kind === 'aim'
    this.dots.forEach((dot, i) => {
      const p = this.trail[i + 1]
      const far = p ? Math.hypot(p.x - x, p.y - y) : 0
      dot.style.opacity = flying ? (clamp(far / 90) * 0.32 * (1 - i / TRAIL)).toFixed(3) : '0'
      if (!p) return
      dot.setAttribute('cx', p.x.toFixed(1))
      dot.setAttribute('cy', p.y.toFixed(1))
      dot.setAttribute('r', (spec.radius * (1 - (i / TRAIL) * 0.75)).toFixed(1))
    })
    const out = 1 - (1 - this.rings) ** 3
    this.ring.setAttribute('r', (spec.radius + out * 190).toFixed(1))
    this.ring.style.opacity = (1 - this.rings).toFixed(3)

    // The words at the edges light up on the side the puck is on.
    for (const sign of this.signs) {
      const [sx, sy] = sign.dataset.sign!.split(',').map(Number)
      const near = flying && ((sx !== 0 && x * sx > CLOSE) || (sy !== 0 && y * sy > CLOSE))
      sign.toggleAttribute('data-near', near)
    }
  }
}
