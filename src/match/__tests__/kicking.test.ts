import { describe, expect, it } from 'vitest'
import { gauss, makeRng } from '../../engine/rng'
import { KICKING, aimAt, aimFor, strikeAt } from '../kicking'

describe('taking the kick yourself', () => {
  it('gives ordinary timing about the kicker’s own chance, from anywhere', () => {
    const rng = makeRng(7)
    for (const from of ['LEFT', 'MIDDLE', 'RIGHT'] as const) {
      for (const [odds, metresOut] of [[0.93, 12], [0.8, 22], [0.6, 35], [0.4, 45]]) {
        const aim = aimFor({ odds, metresOut, from })
        const flush = Math.asin(aim.posts / KICKING.swing) / aim.rate
        let made = 0
        const n = 4000
        for (let i = 0; i < n; i++) {
          const s = strikeAt(aim, aimAt(aim, flush + gauss(rng, 0, KICKING.timing), 0))
          made += s === 'IN' ? 1 : s === 'POST' ? 0.5 : 0
        }
        expect(Math.abs(made / n - odds)).toBeLessThan(0.06)
      }
    }
  })

  it('calls it by where it was pointed', () => {
    const aim = aimFor({ odds: 0.8, metresOut: 22, from: 'LEFT' })
    expect(strikeAt(aim, aim.posts)).toBe('IN')
    expect(strikeAt(aim, aim.posts + aim.half * 1.1)).toBe('POST')
    expect(strikeAt(aim, aim.posts - aim.half * 1.1)).toBe('POST')
    expect(strikeAt(aim, aim.posts + aim.half * 1.5)).toBe('WIDE')
  })
})
