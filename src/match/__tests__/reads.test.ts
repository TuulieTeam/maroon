import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN } from '../../engine'
import { defaultSetup } from '../../engine/__tests__/fixtures'
import type { CoachCall } from '../../engine'
import { playFixture } from '../fixture'
import { readCount } from '../reads'
import { callOdds, judgeCall, slidingDoors } from '../slidingDoors'

const fixture = { setup: defaultSetup(), seed: 11, plan: DEFAULT_PLAN }

/** Coach the whole match, answering every question that has a tell with the right option. */
function readEverything(): CoachCall[] {
  let calls: CoachCall[] = []
  let from = -1
  for (;;) {
    const q = playFixture(fixture, calls).events.find((e) => e.seq > from && e.type === 'DECISION' && e.decision?.on)
    if (!q) return calls
    from = q.seq
    calls = [...calls, { type: 'DECIDE', atSeq: q.seq, choice: q.decision!.on! }]
  }
}

describe('reads', () => {
  it('counts only the calls you made, and gives full marks for reading them all', () => {
    const calls = readEverything()
    const { events } = playFixture(fixture, calls)
    expect(readCount(events, calls)).toEqual({ right: calls.length, total: calls.length })
    expect(readCount(events, [])).toEqual({ right: 0, total: 0 })
  })
})

describe('sliding doors', () => {
  it('shows at most three doors, in match order, none of them the call you made', async () => {
    const calls = readEverything()
    const { doors, reads } = await slidingDoors(fixture, { plan: DEFAULT_PLAN, calls })
    expect(new Set(doors.map((d) => `${d.otherScore.qld}-${d.otherScore.nsw}`)).size).toBe(doors.length)
    expect(doors.length).toBeLessThanOrEqual(3)
    expect(doors.map((d) => d.minute)).toEqual([...doors.map((d) => d.minute)].sort((a, b) => a - b))
    for (const d of doors) expect(d.otherChoice).not.toBe(d.yourChoice)
    expect(reads.right).toBe(reads.total)
  })

  it('odds are repeatable, and flipping the question flips the answer', () => {
    const calls = readEverything()
    const q = playFixture(fixture, calls).events.find((e) => e.seq === calls[0].atSeq)!
    const [a, b] = q.decision!.options.map((o) => o.id)
    const there = callOdds({ fixture, calls, seq: q.seq, yours: a, other: b, runs: 12 })
    const back = callOdds({ fixture, calls, seq: q.seq, yours: b, other: a, runs: 12 })
    expect(callOdds({ fixture, calls, seq: q.seq, yours: a, other: b, runs: 12 })).toEqual(there)
    expect([back.yourWins, back.otherWins]).toEqual([there.otherWins, there.yourWins])
  })

  it('only calls it when the gap is bigger than luck', () => {
    expect(judgeCall({ seq: 0, runs: 100, yourWins: 52, otherWins: 47 })).toBe('even')
    expect(judgeCall({ seq: 0, runs: 100, yourWins: 70, otherWins: 45 })).toBe('good')
    expect(judgeCall({ seq: 0, runs: 100, yourWins: 45, otherWins: 70 })).toBe('bad')
    expect(judgeCall({ seq: 0, runs: 100, yourWins: 0, otherWins: 0 })).toBe('even')
  })
})
