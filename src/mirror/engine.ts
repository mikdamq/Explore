import { Spring } from '../radial-dial/spring'

export const WIDTH = 336
export const SLATS = 14
/** Half the width of the band in which slats are turning. */
export const HALF = 46

const SLAT = WIDTH / SLATS
const FOLLOW = { stiffness: 340, damping: 32 }
const GLIDE = { stiffness: 60, damping: 14 }
const REFUSE = { stiffness: 150, damping: 9.5 }
const FADE = { stiffness: 420, damping: 38 }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (t: number) => t * t * (3 - 2 * t)

interface Mark {
  id: string
  el: HTMLElement
  left: number
  top: number
  width: number
  height: number
  passed: boolean
  turn: Spring
  shown: Spring
}

/**
 * Moves the seam and everything that depends on it. Left of the seam the screen is English,
 * right of it Arabic. Between them, slats turn from one face to the other.
 */
export class MirrorEngine {
  readonly seam = new Spring(WIDTH + HALF, GLIDE, 0.05)
  onRefuse?: (id: string) => void
  onSettle?: (share: number) => void

  private marks: Mark[]
  private slats: { el: HTMLElement; shades: HTMLElement[] }[]
  private english: HTMLElement
  private arabic: HTMLElement
  private crack: HTMLElement
  /** While the seam travels to one mark, the others it passes stay quiet. */
  private seeking: string | null = null
  private frame = 0
  private last = 0
  private scale = 1
  private origin = 0
  private still = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver

  constructor(
    private root: HTMLElement,
    private stage: HTMLElement,
  ) {
    const one = (s: string) => stage.querySelector<HTMLElement>(s)!
    this.english = one('.flat-en')
    this.arabic = one('.flat-ar')
    this.crack = one('.crack')
    this.slats = [...stage.querySelectorAll<HTMLElement>('.slat')].map((el) => ({
      el,
      shades: [...el.querySelectorAll<HTMLElement>('.shade')],
    }))
    this.marks = [...stage.querySelectorAll<HTMLElement>('[data-mark]')].map((el) => ({
      id: el.dataset.mark!,
      el,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      passed: false,
      turn: new Spring(0, REFUSE, 0.2),
      shown: new Spring(0, FADE),
    }))
    this.observer = new ResizeObserver(() => this.measure())
    this.observer.observe(root)
    this.observer.observe(this.arabic)
    document.fonts?.ready.then(() => this.measure())
    this.measure()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.observer.disconnect()
  }

  get share() {
    return clamp((WIDTH + HALF - this.seam.target) / (WIDTH + 2 * HALF), 0, 1)
  }

  /** Viewport point to screen units. */
  locate(x: number, y: number) {
    const box = this.stage.getBoundingClientRect()
    return { x: (x - box.left) / this.scale, y: (y - box.top) / this.scale }
  }

  moveTo(x: number, glide = false) {
    this.seeking = null
    this.seam.configure(glide ? GLIDE : FOLLOW)
    this.seam.target = clamp(x, -HALF, WIDTH + HALF)
    if (this.still.matches) this.seam.snap()
    this.wake()
  }

  /** Lets go of the seam with some of its speed. */
  release() {
    this.moveTo(this.seam.target + clamp(this.seam.velocity * 0.09, -70, 70))
  }

  markAt({ x, y }: { x: number; y: number }) {
    const near = 8
    return this.marks.find(
      (m) =>
        m.passed &&
        x > m.left - near &&
        x < m.left + m.width + near &&
        y > m.top - near &&
        y < m.top + m.height + near,
    )?.id
  }

  /** Brings a mark onto the Arabic side if needed, and has it refuse again. */
  show(id: string) {
    const mark = this.marks.find((m) => m.id === id)
    if (!mark) return
    if (mark.passed) this.refuse(mark)
    else {
      this.moveTo(mark.left - HALF - 14, true)
      this.seeking = id
    }
  }

  private refuse(mark: Mark) {
    // A hard shove that its spring pulls back: it turns far enough to look wrong, then returns.
    if (!this.still.matches) mark.turn.velocity = 2900
    this.wake()
  }

  private measure() {
    if (this.frame === -1) return
    const box = this.stage.getBoundingClientRect()
    this.scale = box.width / WIDTH
    this.origin = box.left - this.root.getBoundingClientRect().left
    const base = this.arabic.getBoundingClientRect()
    for (const m of this.marks) {
      const r = this.arabic.querySelector(`[data-keep="${m.id}"]`)!.getBoundingClientRect()
      m.left = (r.left - base.left) / this.scale
      m.top = (r.top - base.top) / this.scale
      m.width = r.width / this.scale
      m.height = r.height / this.scale
      m.el.style.left = `${m.left}px`
      m.el.style.top = `${m.top}px`
    }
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
    let moving = this.seam.step(dt)
    const seam = this.seam.value
    for (const m of this.marks) {
      const passed = m.left > seam + HALF * 0.45
      if (passed !== m.passed) {
        m.passed = passed
        m.shown.target = passed ? 1 : 0
        if (passed) {
          this.refuse(m)
          if (!this.seeking || this.seeking === m.id) this.onRefuse?.(m.id)
        }
      }
      if (m.shown.step(dt)) moving = true
      if (m.turn.step(dt)) moving = true
    }
    this.draw(seam)
    this.frame = moving ? requestAnimationFrame(this.loop) : 0
    if (!moving) {
      this.seeking = null
      this.onSettle?.(this.share)
    }
  }

  private draw(seam: number) {
    let from = WIDTH
    let to = 0
    this.slats.forEach(({ el, shades }, i) => {
      const centre = (i + 0.5) * SLAT
      const t = clamp((centre - seam + HALF) / (2 * HALF), 0, 1)
      const turning = t > 0 && t < 1
      el.style.visibility = turning ? 'visible' : 'hidden'
      if (!turning) {
        if (t === 1) from = Math.min(from, i * SLAT)
        else to = Math.max(to, (i + 1) * SLAT)
        return
      }
      const angle = smooth(t) * 180
      const dark = Math.sin((angle * Math.PI) / 180)
      el.style.transform = `rotateY(${angle.toFixed(2)}deg)`
      for (const s of shades) s.style.opacity = (dark * 0.85).toFixed(3)
    })
    // Outside the band, two flat copies avoid hairlines between slats.
    this.english.style.clipPath = `inset(0 ${WIDTH - to}px 0 0)`
    this.arabic.style.clipPath = `inset(0 0 0 ${from}px)`
    this.crack.style.transform = `translateX(${seam.toFixed(2)}px)`

    for (const m of this.marks) {
      m.el.style.visibility = m.shown.value > 0.01 ? 'visible' : 'hidden'
      m.el.style.opacity = clamp(m.shown.value, 0, 1).toFixed(3)
      const lift = Math.min(Math.abs(m.turn.value) / 160, 1)
      m.el.style.transform = `perspective(420px) translateZ(${(lift * 46).toFixed(1)}px) rotateY(${m.turn.value.toFixed(2)}deg)`
      m.el.style.setProperty('--glow', (0.35 + lift * 0.65).toFixed(3))
    }
    this.root.style.setProperty('--seam', `${(this.origin + seam * this.scale).toFixed(2)}px`)
  }
}
