import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN } from '../../engine'
import type { CoachCall } from '../../engine'
import { defaultSetup } from '../../engine/__tests__/fixtures'
import { benchNow } from '../bench'
import { playFixture } from '../fixture'

const fixture = { setup: defaultSetup(), seed: 11, plan: DEFAULT_PLAN }

describe('benchNow', () => {
  const shown = 60
  const before = playFixture(fixture, [])
  const { bench } = benchNow(before.bench, before.events, [], shown)
  const off = bench.onField.find((p) => p.slot === 'PL')!
  const on = bench.bench.find((p) => p.usable)!
  const sub: CoachCall = { type: 'SUB', atSeq: shown, offId: off.id, onId: on.id }

  it('shows a sub the moment it is called, and only counts it once', () => {
    const { bench: snaps, events } = playFixture(fixture, [sub])
    for (const at of [shown, shown + 25]) {
      const now = benchNow(snaps, events, [sub], at)
      expect(now.lapsed).toBeNull()
      expect(now.bench.onField.some((p) => p.id === on.id)).toBe(true)
      expect(now.bench.bench.some((p) => p.id === on.id)).toBe(false)
    }
    expect(benchNow(snaps, events, [sub], shown).bench.interchangesLeft).toBe(bench.interchangesLeft - 1)
  })

  it('says so when a sub could not be made', () => {
    const again: CoachCall = { ...sub }
    const calls = [sub, { ...again, offId: bench.onField.find((p) => p.slot === 'PR')!.id }]
    const { bench: snaps, events } = playFixture(fixture, calls)
    expect(benchNow(snaps, events, calls, shown).lapsed?.on).toBe(on.name)
  })

  it('is never behind an interchange that has already been shown', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { bench: snaps, events } = playFixture({ ...fixture, seed }, [])
      for (const e of events) {
        if (e.type !== 'INTERCHANGE' || e.side !== 'QLD') continue
        const now = benchNow(snaps, events, [], e.seq + 1).bench
        expect(now.onField.some((p) => p.id === e.playerOn!.id), `seed ${seed}, seq ${e.seq}`).toBe(true)
      }
    }
  })
})
