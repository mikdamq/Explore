import { describe, expect, it } from 'vitest'
import { LANES, NARROW, WIDE, hitTest, lanes, layout, type Hit } from './geometry'

describe.each([
  ['wide', WIDE],
  ['narrow', NARROW],
])('%s diamond', (_, spec) => {
  it('stays inside the stage and in order', () => {
    for (const phase of [null, 0, 1, 2, 3]) {
      const xs = layout(spec, phase).fans.flatMap(({ near, far }) => [near, far].sort((a, b) => a - b))
      expect([...xs].sort((a, b) => a - b)).toEqual(xs)
      expect(xs[0]).toBeGreaterThan(-spec.width / 2)
      expect(xs[7]).toBeLessThan(spec.width / 2)
    }
  })

  it('settles for every pointer position, from any previous selection', () => {
    const starts: Hit[] = [{ phase: null, lane: null }]
    for (let phase = 0; phase < 4; phase++)
      for (let lane = 0; lane < LANES; lane++) starts.push({ phase, lane })
    for (let x = -spec.width / 2; x <= spec.width / 2; x += 11)
      for (let y = -spec.reach; y <= spec.reach; y += 13)
        for (const start of starts) {
          const first = hitTest(spec, x, y, start)
          const second = hitTest(spec, x, y, first)
          expect(second).toEqual(first)
        }
  })
})

it('gives every slat some height, and the hot one the most', () => {
  for (let hot = 0; hot < LANES; hot++) {
    const b = lanes(hot)
    const sizes = b.slice(1).map((v, i) => v - b[i])
    expect(Math.min(...sizes)).toBeGreaterThan(0.2)
    expect(Math.max(...sizes)).toBeCloseTo(sizes[hot])
  }
})
