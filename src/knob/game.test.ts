import { describe, expect, it } from 'vitest'
import { contrast, greyFor, type Rgb } from './contrast'
import { goalOf, hintOf, judge, ratioAt, reduce, rounds, say, start, summary, type State } from './game'

describe('contrast', () => {
  it('matches known WCAG values', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21)
    expect(contrast([118, 118, 118], [255, 255, 255])).toBeCloseTo(4.54, 2)
    expect(contrast([255, 0, 0], [255, 255, 255])).toBeCloseTo(4.0, 1)
  })

  it('finds a grey for a wanted ratio, on light and on dark', () => {
    for (const surface of [[10, 10, 11], [255, 255, 255]] as Rgb[])
      for (const ratio of [1.5, 3, 4.5, 7, 12])
        expect(Math.abs(contrast(greyFor(surface, ratio), surface) / ratio - 1)).toBeLessThan(0.04)
  })
})

describe.each(rounds.map((r) => [r.sample, r] as const))('%s', (_, r) => {
  it('starts outside the goal and can be solved', () => {
    expect(judge(r, r.from)).not.toBe('hit')
    expect(judge(r, goalOf(r))).toBe('hit')
  })

  it('only gets stronger along the knob', () => {
    if (r.ends) return
    for (let t = 0.02; t <= 1; t += 0.02)
      expect(ratioAt(r, t)).toBeGreaterThanOrEqual(ratioAt(r, t - 0.02))
  })
})

it('tells the truth in the lessons', () => {
  const [sun, red] = rounds.slice(4)
  expect(ratioAt({ ...sun, veil: 0 }, sun.from)).toBeCloseTo(4.5, 1)
  expect(say(ratioAt(sun, sun.from), sun.goal)).toBe('3.1')
  expect(ratioAt(red, 0).toFixed(1)).toBe('3.7')
  expect(ratioAt(red, 1).toFixed(1)).toBe('5.7')
})

it('only uses the goal of 3 for large text', () => {
  // The stage grows to 980 / 900 at most.
  for (const r of rounds) expect(r.size * (980 / 900) >= (r.ends ? 18.66 : 24)).toBe(r.goal === 3)
})

it('never rounds a miss up to a pass', () => {
  expect(say(4.49, 4.5)).toBe('4.4')
  expect(say(4.5, 4.5)).toBe('4.5')
  expect(say(4.49, 3)).toBe('4.5')
})

const play = (turn: (i: number) => number) => {
  let s: State = reduce(start, { type: 'press', turn: 0 })
  rounds.forEach((_, i) => {
    s = reduce(s, { type: 'press', turn: turn(i) })
    s = reduce(s, { type: 'settle' })
    s = reduce(s, { type: 'press', turn: 0 })
  })
  return s
}

describe('the score', () => {
  it('is full for a perfect eye', () => {
    const { label, note } = summary(play((i) => goalOf(rounds[i])).stops)
    expect(parseInt(label)).toBeGreaterThan(96)
    expect(note).toBe('a very sharp eye')
  })

  it('knows which way the eye leans', () => {
    expect(summary(play((i) => goalOf(rounds[i]) - 0.2).stops).note).toBe('you stop too early')
    expect(summary(play((i) => Math.min(1, goalOf(rounds[i]) + 0.2)).stops).note).toBe('you play it safe')
  })

  it('starts clean when played again', () => {
    const end = play(() => 0.5)
    expect(hintOf(end)[1]).toContain('again')
    expect(reduce(end, { type: 'press', turn: 0 })).toEqual({ ...start, round: 0 })
  })
})
