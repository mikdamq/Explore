import { clamp, lerp } from '../radial-dial/geometry'
import { Spring, type SpringConfig } from '../radial-dial/spring'
import { CELLS, Wave, curve, stepX, type Spec, type Verdict } from './string'

const FOLLOW: SpringConfig = { stiffness: 900, damping: 46 }
const LOOSE: SpringConfig = { stiffness: 420, damping: 15 }
const OPEN: SpringConfig = { stiffness: 150, damping: 15 }
const MORPH: SpringConfig = { stiffness: 380, damping: 27 }
const SLIDE: SpringConfig = { stiffness: 62, damping: 10 }
const SWAY: SpringConfig = { stiffness: 46, damping: 3.4 }
const TURN: SpringConfig = { stiffness: 40, damping: 7.5 }
const FADE: SpringConfig = { stiffness: 500, damping: 45 }

export const PILL = { width: 300, height: 72 }

export interface EngineState {
  open: boolean
  values: number[]
  active: number | null
  verdict: Verdict
}

interface Face {
  group: SVGGElement
  eyes: SVGGElement
  mouth: SVGPathElement
  brows: SVGPathElement
  label: SVGTextElement
  grip: HTMLElement
  y: Spring
  size: Spring
  named: Spring
}

/** Runs the string, the faces and the weight, and writes them straight to the DOM. */
export class JourneyEngine {
  private state: EngineState
  private springs: Spring[] = []
  private wave = new Wave()
  private open = this.spring(0, OPEN)
  private width = this.spring(PILL.width, MORPH, 0.05)
  private height = this.spring(PILL.height, MORPH, 0.05)
  private slide = this.spring(0, SLIDE, 0.05)
  private sway = this.spring(0, SWAY, 0.0005)
  private turn = this.spring(0, TURN)
  private light = this.spring(0, FADE)
  private lightX = this.spring(0, MORPH, 0.05)
  private faces: Face[]
  private lines: SVGPathElement[]
  private glow: SVGGElement
  private shine: SVGElement
  private tether: SVGLineElement
  private string: SVGGElement
  private posts: SVGCircleElement[]
  private weight: HTMLElement
  private shell: HTMLElement
  private pill: HTMLElement
  private words: HTMLElement
  private held: { step: number; value: number } | null = null
  private arriving = false
  private pointer: { x: number; y: number } | null = null
  private shape: (x: number) => number = () => 0
  private scale = 1
  private last = 0
  private frame = 0
  private quiet = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver

  constructor(
    private stage: HTMLElement,
    private spec: Spec,
    state: EngineState,
  ) {
    const one = <T extends Element>(s: string) => stage.querySelector<T>(s)!
    this.state = { ...state, open: false }
    this.string = one('.js-string')
    this.lines = [...stage.querySelectorAll<SVGPathElement>('.js-line')]
    this.glow = one('.js-glow')
    this.posts = [...stage.querySelectorAll<SVGCircleElement>('.js-post')]
    this.shine = one('.js-shine')
    this.tether = one('.js-tether')
    this.weight = one('.js-weight')
    this.shell = one('.js-shell')
    this.pill = one('.js-pill')
    this.words = one('.js-words')
    const grips = stage.querySelectorAll<HTMLElement>('.js-grip')
    this.faces = [...stage.querySelectorAll<SVGGElement>('.js-face')].map((group, i) => ({
      group,
      eyes: group.querySelector('.js-eyes')!,
      mouth: group.querySelector('.js-mouth')!,
      brows: group.querySelector('.js-brows')!,
      label: stage.querySelectorAll<SVGTextElement>('.js-label')[i],
      grip: grips[i],
      y: this.spring(0, LOOSE, 0.05),
      size: this.spring(1, MORPH),
      named: this.spring(1, FADE),
    }))
    const resize = () => {
      this.scale = stage.clientWidth / spec.width || 1
      stage.style.setProperty('--scale', String(this.scale))
    }
    this.observer = new ResizeObserver(resize)
    this.observer.observe(stage)
    resize()
    this.update(state)
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.observer.disconnect()
  }

  /** Viewport point to stage units, measured from the centre. */
  locate(x: number, y: number) {
    const box = this.stage.getBoundingClientRect()
    return {
      x: (x - box.left - box.width / 2) / this.scale,
      y: (y - box.top - box.height / 2) / this.scale,
    }
  }

  look(at: { x: number; y: number } | null) {
    this.pointer = at
    this.wake()
  }

  /** Height of the string at x, or null beyond its ends. */
  heightAt(x: number) {
    if (!this.state.open || Math.abs(x) > this.spec.end) return null
    return this.shape(x) + this.wave.value(this.along(x))
  }

  /** Moves a face with the pointer. Past the limits it gives a little, like rubber. */
  hold(step: number, value: number) {
    const over = Math.abs(value) - 1
    this.held = { step, value: over > 0 ? Math.sign(value) * (1 + 0.22 * (1 - Math.exp(-over * 1.6))) : value }
    this.settle()
  }

  release(step: number) {
    const { y } = this.faces[step]
    const from = y.value
    this.held = null
    this.settle()
    const beside = (this.shape(this.x(step) - this.spec.gap) + this.shape(this.x(step) + this.spec.gap)) / 2
    this.pluck(this.x(step), clamp((beside - from) * 0.12, -15, 15))
  }

  pluck(x: number, size: number) {
    if (this.quiet.matches) return
    this.wave.pluck(this.along(x), size)
    this.wake()
  }

  update(next: EngineState) {
    const prev = this.state
    this.state = next
    if (next.open !== prev.open) {
      this.open.target = next.open ? 1 : 0
      this.open.configure(next.open ? OPEN : MORPH)
      this.width.target = next.open ? this.spec.weight * 2 : PILL.width
      this.height.target = next.open ? this.spec.weight * 2 : PILL.height
      if (next.open) this.arriving = true
      else {
        this.held = null
        this.wave.still()
      }
    }
    if (next.verdict.at !== prev.verdict.at) this.arriving = true
    if (next.verdict.good !== prev.verdict.good)
      // It swings up or down on the side with more room.
      this.turn.target = next.verdict.good ? (this.slide.value > 0 ? -1 : 1) : 0
    this.settle()
  }

  private x = (i: number) => stepX(this.spec, i, this.faces.length)
  private along = (x: number) => (x + this.spec.end) / (2 * this.spec.end)

  private settle() {
    const { open, values, active, verdict } = this.state
    this.faces.forEach((f, i) => {
      const held = this.held?.step === i ? this.held.value : null
      f.y.configure(held === null ? LOOSE : FOLLOW)
      f.y.target = open ? -(held ?? values[i]) * this.spec.reach : 0
      f.size.target = held !== null ? 1.22 : active === i ? 1.1 : 1
      f.named.target = verdict.good && verdict.at === i ? 0 : 1
    })
    this.slide.target = open ? this.x(verdict.at) : 0
    this.light.target = open && active !== null ? 1 : 0
    if (active !== null) this.lightX.target = this.x(active)
    this.wake()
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

  private loop = (now: number) => {
    const dt = clamp((now - this.last) / 1000, 0, 0.05)
    this.last = now
    const still = this.quiet.matches
    let moving = false
    const before = this.slide.velocity
    for (const s of this.springs) {
      if (still) s.snap()
      else if (s.step(dt)) moving = true
    }
    // The weight lags behind as it speeds up and swings on when it stops.
    if (!still && this.slide.velocity !== before) {
      this.sway.velocity -= (this.slide.velocity - before) * 0.0052
      moving = true
    }
    if (this.arriving && Math.abs(this.slide.value - this.slide.target) < 5 && this.open.value > 0.9) {
      this.arriving = false
      this.pluck(this.slide.target, this.state.verdict.good ? -7 : 9)
    }
    this.wave.step(dt)
    this.draw()
    this.frame = moving || this.wave.moving ? requestAnimationFrame(this.loop) : 0
  }

  private draw() {
    const { spec, faces } = this
    const f = (n: number) => n.toFixed(2)
    const grown = this.open.value
    const shown = clamp(grown * 1.6)
    const count = faces.length
    this.shape = curve(
      [-spec.end, ...faces.map((_, i) => this.x(i)), spec.end],
      [0, ...faces.map((face) => face.y.value), 0],
    )

    // The string shoots out from the pill to both ends.
    let d = ''
    let length = 0
    let px = 0
    let py = 0
    for (let i = 0; i <= CELLS; i++) {
      const at = i / CELLS
      const x = (at * 2 - 1) * spec.end
      const y = this.shape(x) + this.wave.u[i]
      if (i) length += Math.hypot(x - px, y - py)
      px = x
      py = y
      d += `${i ? 'L' : 'M'}${f(x * grown)} ${f(y)}`
    }
    const thin = clamp((2 * spec.end) / length, 0.5, 1)
    for (const line of this.lines) line.setAttribute('d', d)
    this.posts.forEach((post, i) => post.setAttribute('cx', f((i * 2 - 1) * spec.end * grown)))
    this.string.style.opacity = shown.toFixed(3)
    this.string.style.setProperty('--thin', thin.toFixed(3))
    this.glow.style.opacity = clamp(this.light.value).toFixed(3)
    this.shine.setAttribute('gradientTransform', `translate(${f(this.lightX.value)} 0)`)

    faces.forEach((face, i) => {
      const x = this.x(i) * grown
      const y = face.y.value + this.wave.value(this.along(this.x(i)))
      const feeling = clamp(-face.y.value / spec.reach, -1.1, 1.1)
      const size = face.size.value * clamp(grown * 1.5 - 0.3, 0, 1.2)
      face.group.setAttribute('transform', `translate(${f(x)} ${f(y)}) scale(${size.toFixed(3)})`)
      const r = spec.face
      const bend = feeling * r * 0.36
      face.mouth.setAttribute(
        'd',
        `M${f(-r * 0.4)} ${f(r * 0.34 - bend * 0.5)}Q0 ${f(r * 0.34 + bend * 1.3)} ${f(r * 0.4)} ${f(r * 0.34 - bend * 0.5)}`,
      )
      face.brows.style.opacity = clamp((-feeling - 0.4) * 4).toFixed(2)
      const [dx, dy] = this.pointer ? [this.pointer.x - x, this.pointer.y - y] : [0, 0]
      const far = Math.hypot(dx, dy)
      const glance = far > 1 ? (Math.min(far / 60, 1) * r * 0.12) / far : 0
      face.eyes.setAttribute('transform', `translate(${f(dx * glance)} ${f(dy * glance)})`)
      face.label.setAttribute('transform', `translate(${f(x)} ${f(y - r - 15)})`)
      face.label.style.opacity = (clamp(face.named.value) * shown).toFixed(3)
      face.grip.style.transform = `translate(${f(x)}px,${f(face.y.value)}px)`
    })

    // The weight hangs below its step; as a balloon it has swung round to the top.
    const at = clamp(this.slide.value, this.x(0), this.x(count - 1))
    const hook = this.shape(at) + this.wave.value(this.along(at))
    const angle = this.turn.value * Math.PI + this.sway.value
    const wx = lerp(0, at + Math.sin(angle) * spec.drop, grown)
    const wy = lerp(0, hook + Math.cos(angle) * spec.drop, grown)
    const tilt = -this.sway.value * Math.cos(this.turn.value * Math.PI) * 0.8
    this.weight.style.width = `${f(this.width.value)}px`
    this.weight.style.height = `${f(this.height.value)}px`
    this.weight.style.transform = `translate(${f(wx)}px,${f(wy)}px) translate(-50%,-50%) rotate(${tilt.toFixed(4)}rad)`
    this.tether.setAttribute('x1', f(at * grown))
    this.tether.setAttribute('y1', f(hook))
    this.tether.setAttribute('x2', f(wx))
    this.tether.setAttribute('y2', f(wy))
    const swap = clamp(grown)
    this.shell.style.opacity = (1 - swap).toFixed(3)
    this.pill.style.opacity = clamp(1 - swap * 2).toFixed(3)
    this.words.style.opacity = clamp(swap * 2 - 1).toFixed(3)
  }
}
