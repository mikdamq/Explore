import { describe, expect, it } from 'vitest'
import { NARROW, WIDE, Wave, curve, judge, stepX } from './string'
import { steps } from './steps'

describe('judge', () => {
  it('hangs the weight on the worst step to begin with', () => {
    const verdict = judge(steps.map((s) => s.feeling))
    expect(verdict.good).toBe(false)
    expect(steps[verdict.at].name).toBe('Sign up')
  })

  it('moves on to the next worst once the worst is fixed', () => {
    const before = judge([0, -0.9, -0.4])
    expect(judge([0, 0.5, -0.4], before)).toEqual({ good: false, at: 2 })
  })

  it('does not flicker between near ties', () => {
    const before = judge([0, -0.5, -0.4])
    expect(judge([0, -0.5, -0.52], before)).toBe(before)
    expect(judge([0, -0.5, -0.6], before).at).toBe(2)
  })

  it('becomes a balloon on the best step when nothing is bad', () => {
    const good = judge([0.2, 0.9, 0.3])
    expect(good).toEqual({ good: true, at: 1 })
    expect(judge([0.05, 0.9, 0.3], good)).toBe(good)
    expect(judge([-0.1, 0.9, 0.3], good)).toEqual({ good: false, at: 0 })
  })
})

it('keeps the lowest and highest point of the string on a step', () => {
  const xs = [-3, -2, -1, 0, 1, 2]
  const ys = [0, 5, -80, 90, 85, 0]
  const at = curve(xs, ys)
  xs.forEach((x, i) => expect(at(x)).toBeCloseTo(ys[i]))
  for (let x = -3; x <= 2; x += 0.01) {
    expect(at(x)).toBeLessThanOrEqual(90.0001)
    expect(at(x)).toBeGreaterThanOrEqual(-80.0001)
  }
})

it('rings after a pluck, stays tied at both ends and comes to rest', () => {
  const wave = new Wave()
  wave.pluck(0.3, 12)
  let peak = 0
  for (let t = 0; t < 0.1; t += 1 / 60) {
    wave.step(1 / 60)
    peak = Math.max(peak, ...wave.u.map(Math.abs))
  }
  expect(peak).toBeGreaterThan(6)
  expect(peak).toBeLessThan(24)
  for (let t = 0; t < 6; t += 1 / 60) wave.step(1 / 60)
  expect([wave.u[0], wave.u[120]]).toEqual([0, 0])
  expect(wave.moving).toBe(false)
})

it.each([
  ['wide', WIDE],
  ['narrow', NARROW],
])('has room for the weight at every step (%s)', (_, s) => {
  expect(-stepX(s, 0, steps.length) + s.weight).toBeLessThanOrEqual(s.width / 2)
  expect(s.reach + s.drop + s.weight).toBeLessThanOrEqual(s.height / 2)
  expect(s.drop).toBeGreaterThan(s.face + s.weight)
})
