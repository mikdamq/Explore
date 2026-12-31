import { clamp } from '../radial-dial/geometry'
import { Spring, type SpringConfig } from '../radial-dial/spring'
import { inkAt, ratioAt, say, type Round } from './game'

export interface Spec {
  width: number
  height: number
  /** Radius of the knob with its grip. */
  radius: number
  face: number
  ring: number
  pill: { w: number; h: number }
}

export const WIDE: Spec = { width: 900, height: 480, radius: 152, face: 128, ring: 172, pill: { w: 470, h: 124 } }
export const NARROW: Spec = { width: 372, height: 388, radius: 128, face: 108, ring: 144, pill: { w: 336, h: 108 } }

export const SWEEP = 135
export const TICKS = 55

const TURN: SpringConfig = { stiffness: 900, damping: 52 }
const GLIDE: SpringConfig = { stiffness: 34, damping: 10.5 }
const SHAPE: SpringConfig = { stiffness: 330, damping: 23 }
const FADE: SpringConfig = { stiffness: 420, damping: 41 }

export interface Pose {
  round: Round | null
  /** Moves the knob to a position; null leaves it where the player put it. */
  turn: number | null
  glide: boolean
}

/** Turns the knob, colours the text to match and lights the ring. */
export class KnobEngine {
  private springs: Spring[] = []
  private turn = this.spring(0, TURN)
  private w = this.spring(0, SHAPE, 0.05)
  private h = this.spring(0, SHAPE, 0.05)
  private open = this.spring(0, FADE)
  private press = this.spring(1, SHAPE)
  private pulse = 1
  private round: Round | null = null
  private ticks: SVGLineElement[]
  private wave: SVGCircleElement
  private scale = 1
  private last = 0
  private frame = 0
  private fresh = true
  private lit = -1
  private quiet = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver

  constructor(
    private stage: HTMLElement,
    private spec: Spec,
  ) {
    this.ticks = [...stage.querySelectorAll<SVGLineElement>('.ck-tick')]
    this.wave = stage.querySelector('.ck-wave')!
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

  /** Where the player has turned it to, from 0 to 1. */
  get value() {
    return this.turn.target
  }

  locate(x: number, y: number) {
    const box = this.stage.getBoundingClientRect()
    return {
      x: (x - box.left - box.width / 2) / this.scale,
      y: (y - box.top - box.height / 2) / this.scale,
    }
  }

  set({ round, turn, glide }: Pose) {
    const { spec } = this
    if (round) this.round = round
    this.open.target = round ? 1 : 0
    this.w.target = round ? spec.radius * 2 : spec.pill.w
    this.h.target = round ? spec.radius * 2 : spec.pill.h
    if (turn !== null) {
      this.turn.configure(glide ? GLIDE : SHAPE)
      this.turn.target = turn
    }
    if (this.fresh) for (const s of this.springs) s.snap()
    this.fresh = false
    this.lit = -1
    this.wake()
  }

  /** Returns true when the turn passed a tick. */
  add(by: number) {
    const before = Math.round(this.turn.target * (TICKS - 1))
    this.turn.configure(TURN)
    this.turn.target = clamp(this.turn.target + by)
    this.wake()
    return Math.round(this.turn.target * (TICKS - 1)) !== before
  }

  push(down: boolean) {
    this.press.target = down ? 0.965 : 1
    this.wake()
  }

  cheer() {
    if (this.quiet.matches) return
    this.pulse = 0
    this.press.velocity = 1.6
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
    let moving = false
    for (const s of this.springs) {
      if (this.quiet.matches) s.snap()
      else if (s.step(dt)) moving = true
    }
    if (this.pulse < 1) {
      this.pulse = Math.min(1, this.pulse + dt / 0.7)
      moving = true
    }
    this.draw()
    this.frame = moving ? requestAnimationFrame(this.loop) : 0
  }

  private draw() {
    const { stage, spec, round } = this
    const turn = clamp(this.turn.value)
    const open = clamp(this.open.value)
    const w = Math.max(this.w.value, 10)
    const h = Math.max(this.h.value, 10)
    const set = (name: string, value: string) => stage.style.setProperty(name, value)
    set('--w', `${w.toFixed(2)}px`)
    set('--h', `${h.toFixed(2)}px`)
    set('--corner', `${Math.min(w / 2, h / 2).toFixed(1)}px`)
    set('--press', this.press.value.toFixed(4))
    set('--open', open.toFixed(3))
    set('--angle', `${((turn * 2 - 1) * SWEEP).toFixed(2)}deg`)

    if (round) {
      set('--ink', `rgb(${inkAt(round, turn).join(' ')})`)
      const number = stage.querySelector('.ck-number')
      if (number) number.textContent = say(ratioAt(round, turn), round.goal)
    }

    const lit = Math.round(turn * (TICKS - 1))
    if (lit !== this.lit) {
      this.lit = lit
      this.ticks.forEach((tick, i) => {
        tick.toggleAttribute('data-lit', round?.ends ? i === lit : i <= lit)
        tick.toggleAttribute('data-now', i === lit)
      })
    }
    const out = 1 - (1 - this.pulse) ** 3
    this.wave.setAttribute('r', (spec.radius + out * 150).toFixed(1))
    this.wave.style.opacity = (1 - this.pulse).toFixed(3)
  }
}
