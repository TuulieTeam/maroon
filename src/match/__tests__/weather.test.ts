import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN, goalOdds, simulateMatch } from '../../engine'
import { defaultSetup, makePlayer } from '../../engine/__tests__/fixtures'
import { isWet } from '../weather'

const share = (venue: Parameters<typeof isWet>[1]) => Array.from({ length: 3000 }, (_, i) => isWet(i * 7919, venue)).filter(Boolean).length / 3000

describe('the weather', () => {
  it('is the same for everyone playing the same match', () => {
    for (let s = 0; s < 50; s++) expect(isWet(s, 'MCG')).toBe(isWet(s, 'MCG'))
  })

  it('rains sometimes, and in Sydney more than Brisbane', () => {
    expect(share('SUNCORP')).toBeGreaterThan(0.08)
    expect(share('SUNCORP')).toBeLessThan(0.17)
    expect(share('ACCOR_SYD')).toBeGreaterThan(share('SUNCORP') + 0.05)
    expect(share('ACCOR_SYD')).toBeLessThan(0.3)
  })
})

describe('a wet night', () => {
  const play = (seed: number, wet?: boolean, style: 'CONTROL' | 'EXPANSIVE' | 'BALANCED' = 'BALANCED') =>
    simulateMatch({ ...defaultSetup(), wet, coaching: { plan: { ...DEFAULT_PLAN, style }, calls: [] } }, seed)

  it('leaves a dry match exactly as it was', () => {
    expect(play(4, false).events).toEqual(play(4).events)
  })

  it('means more dropped ball, most of all if you throw it around', () => {
    const errors = (style: 'CONTROL' | 'EXPANSIVE', wet: boolean) => {
      let n = 0
      for (let s = 0; s < 80; s++) n += play(s, wet, style).stats.errors.QLD
      return n / 80
    }
    const safe = errors('CONTROL', true) - errors('CONTROL', false)
    const loose = errors('EXPANSIVE', true) - errors('EXPANSIVE', false)
    expect(loose).toBeGreaterThan(1)
    expect(loose).toBeGreaterThan(safe)
  })

  it('makes every shot at goal a bit harder', () => {
    const kicker = { ...makePlayer('boot', 70), goalKicking: 80 }
    expect(goalOdds(kicker, 80, 'LEFT', true)).toBeCloseTo(goalOdds(kicker, 80, 'LEFT') - 0.06)
  })

  it('gets a mention from the box, and never on a dry night', () => {
    const heard = (wet: boolean) => play(4, wet).events.find((e) => e.type === 'KICKOFF')!.commentary
    expect(heard(true)).toContain('bucketing')
    expect(heard(false)).not.toContain('bucketing')
  })
})
