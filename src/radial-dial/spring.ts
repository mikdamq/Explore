export interface SpringConfig {
  stiffness: number
  damping: number
}

/** A damped spring that keeps its velocity when retargeted, so motion never jumps. */
export class Spring {
  value: number
  target: number
  velocity = 0

  constructor(
    initial: number,
    private config: SpringConfig,
    /** How close counts as arrived. Raise it for values in pixels or degrees. */
    private precision = 0.0008,
  ) {
    this.value = this.target = initial
  }

  configure(config: SpringConfig) {
    this.config = config
  }

  snap(value = this.target) {
    this.value = this.target = value
    this.velocity = 0
  }

  /** Advances by `dt` seconds. Returns true while still moving. */
  step(dt: number): boolean {
    if (this.value === this.target && this.velocity === 0) return false
    const steps = Math.max(1, Math.ceil(dt / 0.004))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      const force = (this.target - this.value) * this.config.stiffness
      this.velocity += (force - this.velocity * this.config.damping) * h
      this.value += this.velocity * h
    }
    if (
      Math.abs(this.target - this.value) < this.precision &&
      Math.abs(this.velocity) < this.precision * 10
    ) {
      this.snap()
      return false
    }
    return true
  }
}
