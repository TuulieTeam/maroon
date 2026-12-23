import { describe, expect, it } from 'vitest'
import { simulateMatch } from '../simulate'
import { defaultSetup } from './fixtures'

/**
 * The booth is a three-man box and NOTHING else may speak over live play:
 * Mat Thompson solo on play-by-play, expert comments from Andrew Johns and Cameron Smith.
 * (The studio desk around the match — broadcast.ts — keeps its own wider cast.)
 */
describe('the commentary booth', () => {
  it('every play-by-play line is Mat Thompson; every expert line is Johns or Smith', () => {
    const experts = new Set(['Andrew Johns', 'Cameron Smith'])
    const heardExperts = new Set<string>()
    for (const seed of [1, 42, 99, 777, 2024]) {
      const { events } = simulateMatch(defaultSetup(), seed)
      for (const e of events) {
        if (e.type === 'COLOR') {
          expect(experts.has(e.persona ?? ''), `expert was ${e.persona}`).toBe(true)
          expect(e.personaRole).toBe('Analyst')
          heardExperts.add(e.persona!)
        } else {
          expect(e.persona, `caller for ${e.type}`).toBe('Mat Thompson')
          expect(e.personaRole).toBe('Caller')
        }
      }
    }
    // Both experts actually get on air across a handful of matches.
    expect([...heardExperts].sort()).toEqual(['Andrew Johns', 'Cameron Smith'])
  })
})
