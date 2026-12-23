import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN } from '../coaching'
import { simulateMatch } from '../simulate'
import type { CoachCall } from '../coaching'
import type { MatchEvent } from '../types'
import { defaultSetup } from './fixtures'

const play = (seed: number, calls: CoachCall[] = []) =>
  simulateMatch({ ...defaultSetup(), coaching: { plan: DEFAULT_PLAN, calls } }, seed)

/** The next thing that happens on the field, skipping talk and men coming and going. */
const ASIDES = new Set(['COLOR', 'TACTICS', 'INTERCHANGE', 'HIA_PASS', 'HIA_FAIL', 'SIN_BIN_RETURN', 'RESERVE_ACTIVATED'])
const nextPlay = (events: MatchEvent[], after: number) => events.slice(after + 1).find((e) => !ASIDES.has(e.type))!

describe('a call made on the siren', () => {
  it('is always played out before the half ends', () => {
    let late = 0
    for (let seed = 0; seed < 250; seed++) {
      for (const q of play(seed).events) {
        const minute = q.minute
        if (q.type !== 'DECISION' || !((minute >= 39 && minute <= 41) || minute >= 79)) continue
        const choice = q.decision!.kind === 'LAST_TACKLE' ? 'RUN' : 'TAP'
        if (!q.decision!.options.some((o) => o.id === choice)) continue
        late++
        const { events } = play(seed, [{ type: 'DECIDE', atSeq: q.seq, choice }])
        expect(['HALF_TIME', 'FULL_TIME', 'GOLDEN_POINT'], `seed ${seed}, seq ${q.seq}`).not.toContain(nextPlay(events, q.seq).type)
      }
    }
    expect(late).toBeGreaterThan(40)
  })
})

describe('six tackles', () => {
  it('a break on the last still ends the set', () => {
    for (let seed = 0; seed < 150; seed++) {
      const { events } = play(seed)
      events.forEach((e, i) => {
        if (e.type !== 'LINE_BREAK' && e.type !== 'HALF_BREAK') return
        const before = events.slice(0, i).findLast((x) => !ASIDES.has(x.type) && x.type !== 'HEAD_KNOCK')
        if (before?.live?.tackle !== 5 || before.live.possession !== e.side || e.live?.tackle !== 6) return
        const next = nextPlay(events, e.seq)
        if (next.side === e.side) expect(['DECISION', 'KICK', 'HEAD_KNOCK', 'FIELD_GOAL', 'HALF_TIME', 'FULL_TIME', 'GOLDEN_POINT']).toContain(next.type)
      })
    }
  })
})

describe('the box', () => {
  it('can always send a man back on once he has passed his head check', () => {
    let passed = 0
    for (let seed = 0; seed < 400; seed++) {
      const { events, bench } = play(seed)
      for (const e of events) {
        if (e.type !== 'HIA_PASS' || e.side !== 'QLD') continue
        const seen = bench.find((b) => b.seq > e.seq)?.bench.find((p) => p.id === e.attacker!.id)
        if (!seen) continue
        passed++
        expect(seen.usable, `seed ${seed}`).toBe(true)
      }
    }
    expect(passed).toBeGreaterThan(10)
  })
})
