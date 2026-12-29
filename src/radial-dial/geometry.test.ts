import { describe, expect, it } from 'vitest'
import { hitTest, layout, polar, restCentre, wedgePath } from './geometry'
import { Spring } from './spring'

const none = { tool: null, action: null }
const counts = Array(8).fill(3)

describe('layout', () => {
  it.each([3, 5, 8, 12])('fills the circle in order with %i tools', (n) => {
    for (let active = 0; active < n; active++) {
      const { edges } = layout(n, active)
      for (let i = 0; i < n; i++) {
        const end = i + 1 < n ? edges[i + 1] : edges[0] + 360
        expect(end - edges[i]).toBeGreaterThan(5)
      }
    }
  })

  it('keeps the active wedge centred on its resting angle', () => {
    const { edges } = layout(8, 3)
    expect((edges[3] + edges[4]) / 2).toBeCloseTo(restCentre(3, 8))
  })
})

describe('hitTest', () => {
  it('selects nothing in the centre', () => {
    expect(hitTest(10, 10, counts, none)).toEqual(none)
  })

  it('selects the tool in that direction, then its actions farther out', () => {
    const near = hitTest(...polar(150, 67.5), counts, none)
    expect(near).toEqual({ tool: 1, action: null })
    expect(hitTest(...polar(230, 67.5), counts, near)).toEqual({ tool: 1, action: 1 })
    expect(hitTest(...polar(230, 30), counts, near)).toEqual({ tool: 1, action: 0 })
  })

  it('settles on one tool for every angle, so borders cannot flicker', () => {
    for (let a = 0; a < 360; a += 0.5) {
      const at = polar(150, a)
      const first = hitTest(...at, counts, none)
      const second = hitTest(...at, counts, first)
      expect(hitTest(...at, counts, second)).toEqual(second)
    }
  })

  it.each([8, 10, 12])('keeps the wedge that was pointed at, with %i tools', (n) => {
    const plain = Array(n).fill(0)
    for (let from = 0; from < n; from++) {
      const { edges } = layout(n, from)
      for (let to = 0; to < n; to++) {
        const end = to + 1 < n ? edges[to + 1] : edges[0] + 360
        const at = polar(150, (edges[to] + end) / 2)
        const first = hitTest(...at, plain, { tool: from, action: null })
        expect(first.tool).toBe(to)
        expect(hitTest(...at, plain, first).tool).toBe(to)
      }
    }
  })

  it('reaches every pinned action, including those past the wedge edge', () => {
    const five = Array(10).fill(5)
    const prev = { tool: 2, action: null }
    const found = [-36, -18, 0, 18, 36].map(
      (d) => hitTest(...polar(230, restCentre(2, 10) + d), five, prev, true),
    )
    expect(found).toEqual([0, 1, 2, 3, 4].map((action) => ({ tool: 2, action })))
  })

  it('has no action ring for a tool without actions', () => {
    expect(hitTest(...polar(230, 22), [0, 1, 1], none)).toEqual({ tool: 0, action: null })
  })
})

it('draws finite paths even when a wedge is collapsed', () => {
  expect(wedgePath(10, 10.1, 100, 100)).not.toMatch(/NaN|Infinity/)
})

it('spring settles on a target changed mid-flight', () => {
  const s = new Spring(0, { stiffness: 400, damping: 30 })
  s.target = 1
  for (let i = 0; i < 5; i++) s.step(1 / 60)
  s.target = -1
  for (let i = 0; i < 200; i++) s.step(1 / 60)
  expect(s.value).toBe(-1)
})
