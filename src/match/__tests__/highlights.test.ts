import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN } from '../../engine'
import { defaultSetup } from '../../engine/__tests__/fixtures'
import { playFixture } from '../fixture'
import { highlights } from '../highlights'

describe('highlights', () => {
  it('shows real scores, in order, each with a run-up that belongs to it', () => {
    let clips = 0
    for (let seed = 0; seed < 40; seed++) {
      const result = playFixture({ setup: defaultSetup(), seed, plan: DEFAULT_PLAN }, [])
      const reel = highlights(result)
      const scores = result.events.filter((e) => e.type === 'TRY' || e.type === 'FIELD_GOAL').length
      expect(reel).toHaveLength(Math.min(5, scores))
      expect(reel.map((c) => c.events.at(-1)!.seq)).toEqual(reel.map((c) => c.events.at(-1)!.seq).sort((a, b) => a - b))
      for (const c of reel) {
        clips++
        const end = c.events.at(-1)!
        expect(end.attacker!.name).toBe(c.name)
        for (const e of c.events.slice(0, -1)) {
          expect(e.score.qld + e.score.nsw).toBeLessThan(end.score.qld + end.score.nsw)
          expect(['TRY', 'DECISION', 'COLOR', 'HALF_TIME']).not.toContain(e.type)
        }
      }
    }
    expect(clips).toBeGreaterThan(80)
  })
})
