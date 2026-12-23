import { describe, expect, it } from 'vitest'
import { simulateMatch } from '../simulate'
import { defaultSetup } from './fixtures'
import { VENUES } from '../../series/venues'

describe('a one-off match', () => {
  it('never talks about a series, and never leaves a gap in a line', () => {
    for (let seed = 0; seed < 60; seed++) {
      const { broadcast, iconicMoment } = simulateMatch(
        {
          ...defaultSetup(),
          series: { gameNumber: 1, seriesScore: { qld: 0, nsw: 0 }, venue: VENUES.MCG, stakes: 'OPENER', oneOff: true },
        },
        seed,
      )
      const text = [...broadcast.preGame, ...broadcast.halfTime, ...broadcast.postGame].map((s) => JSON.stringify(s)).join('\n')
      expect(text).not.toMatch(/first blood|one-nil|Origin I\b|dead rubber/i)
      expect(text).not.toMatch(/\{\w+\}|\. got sorted|\. stopped being/)
      expect(iconicMoment?.line ?? '').not.toMatch(/\b\d*[123]th\b(?<!1[123]th)|minute 0\b/)
    }
  })
})
