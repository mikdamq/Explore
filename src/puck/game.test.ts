import { describe, expect, it } from 'vitest'
import { ROUNDS, calls, corners, hintOf, reduce, start, summary, type State } from './game'

const play = (answer: (i: number) => { x: number; y: number }, pick = [corners[0].name]) => {
  let s: State = reduce(start, { type: 'press' })
  calls.forEach((_, i) => {
    s = reduce(s, { type: 'land', side: answer(i) })
    s = reduce(s, { type: 'corrected' })
    s = reduce(s, { type: 'press' })
  })
  for (const name of pick) s = reduce(s, { type: 'choose', name })
  return s
}

describe('the game', () => {
  it('gives a full score for a perfect round', () => {
    const end = play((i) => calls[i].answer)
    expect(summary(end.score)).toEqual({ label: `${ROUNDS} of ${ROUNDS}`, note: 'every call right' })
  })

  it('counts only the first try', () => {
    const end = play((i) => calls[i].answer, ['Dark mode', '3D logo', 'Guest checkout'])
    expect(end.score).toHaveLength(ROUNDS)
    expect(summary(end.score).label).toBe('6 of 7')
  })

  it('notices when the boss wins', () => {
    const end = play((i) => (calls[i].name === '3D logo' ? { x: 1, y: -1 } : calls[i].answer))
    expect(summary(end.score).note).toBe('the boss got you')
  })

  it('ignores the other axis while only one is being taught', () => {
    const s = reduce(reduce(start, { type: 'press' }), { type: 'land', side: { x: 1, y: -1 } })
    expect(s.score).toEqual([true])
  })

  it('asks again after a weak flick, without counting it', () => {
    const s = reduce(reduce(start, { type: 'press' }), { type: 'land', side: { x: 1, y: 0 } })
    expect(s).toMatchObject({ phase: 'aim', weak: true, score: [] })
    expect(hintOf(s)[1]).toContain('harder')
  })

  it('cannot be skipped by pressing', () => {
    const s = reduce(start, { type: 'press' })
    expect(reduce(s, { type: 'press' })).toBe(s)
  })

  it('starts clean when played again', () => {
    const end = play((i) => calls[i].answer)
    expect(reduce(end, { type: 'press' })).toEqual({ ...start, round: 0 })
  })
})

it('uses each corner once, with the quick win first', () => {
  expect(corners.map((c) => `${c.answer.x}${c.answer.y}`).sort()).toEqual(['-1-1', '-11', '1-1', '11'])
  expect(corners[0].verdict).toBe('Quick win')
})
