import { describe, expect, it } from 'vitest'
import { PIECES, laws, reduce, sceneOf, start, type State } from './laws'
import { STAGE } from './engine'

/** Presses whatever moves the law on, or waits when it runs by itself. */
function playThrough(law: number, slow: number, roll = 0): State[] {
  let at = 1000 * 63 + roll
  let state = reduce({ ...start, law }, { type: 'press', id: 0, at })
  const path = [state]
  for (let guard = 0; !state.play.result && guard < 40; guard++) {
    const scene = sceneOf(state, false)
    at += slow * (guard + 1)
    if (scene.wait) state = reduce(state, { type: 'timer', at })
    else {
      const before = state
      for (let id = 0; id < scene.pieces.length && state.play === before.play; id++)
        state = reduce(state, { type: 'press', id, at })
    }
    path.push(state)
  }
  return path
}

describe.each(laws.map((l, i) => [l.name, i] as const))('%s', (_, i) => {
  it('can always be finished, and is marked as seen', () => {
    const end = playThrough(i, 100).at(-1)!
    expect(end.play.result).not.toBeNull()
    expect(end.seen[i]).toBe(true)
  })

  it('keeps every piece on the stage and leaves separate pieces room', () => {
    for (const narrow of [true, false])
      for (const roll of [0, 1, 2, 3, 4, 5, 6])
        for (const state of playThrough(i, 100, roll)) {
          const { width, height } = STAGE[narrow ? 'narrow' : 'wide']
          const { pieces } = sceneOf(state, narrow)
          expect(pieces.length).toBeLessThanOrEqual(PIECES)
          for (const p of pieces) {
            expect(Math.abs(p.x) + p.w / 2).toBeLessThanOrEqual(width / 2)
            expect(Math.abs(p.y) + p.h / 2).toBeLessThanOrEqual(height / 2)
          }
          // Jakob's close button sits on its card on purpose.
          if (laws[i].name.startsWith('Jakob')) continue
          pieces.forEach((a, m) =>
            pieces.slice(m + 1).forEach((b) => {
              const apart =
                Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2
              expect(apart).toBe(true)
            }),
          )
        }
  })
})

it('reports the time it measured, not an invented one', () => {
  const at = (state: State, ms: number, id = 0) => reduce(state, { type: 'press', id, at: ms })
  let fitts = at(start, 10_000)
  fitts = at(fitts, 10_400)
  fitts = at(fitts, 11_000)
  fitts = at(fitts, 12_300)
  expect(fitts.play.result).toEqual({ label: '0.40 s → 1.30 s', note: expect.stringContaining('tiny and far') })
})

it('says so when someone beats the law', () => {
  const at = (state: State, ms: number) => reduce(state, { type: 'press', id: 0, at: ms })
  const end = [900, 1200, 1400].reduce(at, at(start, 0))
  expect(end.play.result!.note).toContain('beat it')
})

it('refuses the wrong choice and keeps the clock running', () => {
  const asked = reduce({ ...start, law: 1 }, { type: 'press', id: 0, at: 0 })
  const wrong = reduce(asked, { type: 'press', id: 1, at: 500 })
  expect(wrong.refused).toEqual({ id: 1, count: 1 })
  const right = reduce(wrong, { type: 'press', id: 0, at: 900 })
  expect(right.play.times).toEqual([900])
})

it('goes round to the first law after the last', () => {
  const end = playThrough(7, 100).at(-1)!
  expect(reduce(end, { type: 'press', id: 0, at: 0 }).law).toBe(0)
})
