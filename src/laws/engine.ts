import { clamp } from '../radial-dial/geometry'
import { Spring, type SpringConfig } from '../radial-dial/spring'
import type { Piece } from './laws'

export const STAGE = {
  wide: { width: 900, height: 420 },
  narrow: { width: 372, height: 440 },
}

const FADE: SpringConfig = { stiffness: 700, damping: 53 }
const PRESS: SpringConfig = { stiffness: 620, damping: 26 }
const SHAKE: SpringConfig = { stiffness: 1500, damping: 20 }
const FILL: SpringConfig = { stiffness: 260, damping: 22 }

interface Body {
  el: HTMLElement
  x: Spring
  y: Spring
  w: Spring
  h: Spring
  show: Spring
  press: Spring
  shake: Spring
  fill: Spring
}

/** Flies up to nine pieces around the stage. Unused ones wait, folded, inside the first. */
export class ButtonEngine {
  private bodies: Body[]
  private frame = 0
  private last = 0
  private fresh = true
  private quiet = matchMedia('(prefers-reduced-motion: reduce)')
  private observer: ResizeObserver

  constructor(
    stage: HTMLElement,
    width: number,
  ) {
    this.bodies = [...stage.querySelectorAll<HTMLElement>('.lb-piece')].map((el, i) => {
      // Each piece is a little lazier than the one before, so a split fans out.
      const move = { stiffness: 330 - i * 16, damping: 25 - i * 0.7 }
      return {
        el,
        x: new Spring(0, move, 0.05),
        y: new Spring(0, move, 0.05),
        w: new Spring(60, move, 0.05),
        h: new Spring(60, move, 0.05),
        show: new Spring(0, FADE),
        press: new Spring(1, PRESS),
        shake: new Spring(0, SHAKE, 0.05),
        fill: new Spring(0, FILL),
      }
    })
    this.observer = new ResizeObserver(() =>
      stage.style.setProperty('--scale', String(stage.clientWidth / width)),
    )
    this.observer.observe(stage)
    stage.style.setProperty('--scale', String(stage.clientWidth / width))
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.observer.disconnect()
  }

  show(pieces: Piece[]) {
    const [home] = this.bodies
    this.bodies.forEach((b, i) => {
      const p = pieces[i]
      const at = p ?? pieces[0]
      if (p && i && b.show.value < 0.02) {
        // Split off from wherever the first piece is right now.
        b.x.snap(home.x.value)
        b.y.snap(home.y.value)
        b.w.snap(Math.min(home.w.value, p.w))
        b.h.snap(Math.min(home.h.value, p.h))
      }
      b.x.target = at.x
      b.y.target = at.y
      b.w.target = p ? p.w : Math.min(at.w, 50)
      b.h.target = p ? p.h : Math.min(at.h, 50)
      b.show.target = p ? 1 : 0
      b.fill.target = p?.fill ?? 0
    })
    if (this.fresh) for (const b of this.bodies) for (const s of this.springs(b)) s.snap()
    this.fresh = false
    this.wake()
  }

  hold(id: number, down: boolean) {
    this.bodies[id].press.target = down ? 0.93 : 1
    this.wake()
  }

  /** A soft push outwards, when a press has landed. */
  bump(id: number) {
    if (this.quiet.matches) return
    this.bodies[id].press.velocity = 1.9
    this.wake()
  }

  refuse(id: number) {
    if (this.quiet.matches) return
    this.bodies[id].shake.velocity = 620
    this.wake()
  }

  private springs = (b: Body) => [b.x, b.y, b.w, b.h, b.show, b.press, b.shake, b.fill]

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
    for (const b of this.bodies)
      for (const s of this.springs(b)) {
        if (still && s !== b.show) s.snap()
        else if (s.step(dt)) moving = true
      }
    for (const b of this.bodies) this.draw(b)
    this.frame = moving ? requestAnimationFrame(this.loop) : 0
  }

  private draw({ el, x, y, w, h, show, press, shake, fill }: Body) {
    const seen = show.value > 0.01
    el.style.visibility = seen ? 'visible' : 'hidden'
    if (!seen) return
    // Speed stretches a piece along its path.
    const sx = 1 + clamp((Math.abs(x.velocity) - Math.abs(y.velocity)) / 14000, -0.12, 0.16)
    const width = Math.max(w.value, 8)
    const height = Math.max(h.value, 8)
    el.style.width = `${width.toFixed(2)}px`
    el.style.height = `${height.toFixed(2)}px`
    el.style.borderRadius = `${Math.min(height / 2, width / 2, 50).toFixed(1)}px`
    el.style.opacity = clamp(show.value).toFixed(3)
    el.style.transform =
      `translate(${(x.value + shake.value).toFixed(2)}px,${y.value.toFixed(2)}px) translate(-50%,-50%) ` +
      `scale(${(press.value * sx).toFixed(4)},${(press.value / sx).toFixed(4)})`
    el.style.setProperty('--fill', clamp(fill.value).toFixed(3))
  }
}
