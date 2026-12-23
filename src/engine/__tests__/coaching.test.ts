import { describe, expect, it } from 'vitest'
import { simulateMatch } from '../simulate'
import { DEFAULT_PLAN, awayOdds, goalOdds, rallyStrength, readEdge, shedRead, talkEffect } from '../coaching'
import { resolveKick } from '../ratings'
import { makeRng } from '../rng'
import type { CoachCall, GamePlan } from '../coaching'
import { bluesById } from '../../data/bluesVariants'
import type { MatchEvent, MatchResult, SelectedTeam } from '../types'
import { defaultSetup, makePlayer } from './fixtures'

const coached = (calls: CoachCall[] = [], plan: GamePlan = DEFAULT_PLAN) => ({
  ...defaultSetup(),
  coaching: { plan, calls },
})
const decisions = (r: MatchResult) => r.events.filter((e) => e.type === 'DECISION')
const shown = (events: MatchEvent[], n: number) => events.slice(0, n).map((e) => ({ ...e, chosen: undefined }))

describe('the coach’s box: replay contract', () => {
  it('seq is always the index, coached or not', () => {
    for (let seed = 0; seed < 20; seed++) {
      simulateMatch(coached(), seed).events.forEach((e, i) => expect(e.seq).toBe(i))
    }
  })

  it('a coach who never touches anything gets exactly the assistant’s match', () => {
    for (let seed = 0; seed < 40; seed++) {
      const plain = simulateMatch(defaultSetup(), seed)
      const silent = simulateMatch(coached(), seed)
      expect(silent.finalScore).toEqual(plain.finalScore)
      expect(silent.events.filter((e) => e.type !== 'DECISION').map((e) => e.commentary)).toEqual(
        plain.events.map((e) => e.commentary),
      )
    }
  })

  it('a call never changes anything already shown', () => {
    for (let seed = 0; seed < 25; seed++) {
      const before = simulateMatch(coached(), seed)
      const at = Math.floor(before.events.length / 2)
      const after = simulateMatch(
        coached([{ type: 'PLAN', atSeq: at, plan: { focus: 'LEFT', style: 'EXPANSIVE', defence: 'RUSH' } }]),
        seed,
      )
      expect(shown(after.events, at)).toEqual(shown(before.events, at))
      expect(after.events.some((e) => e.type === 'TACTICS' && e.side === 'QLD' && e.seq >= at)).toBe(true)
    }
  })

  it('answering a question leaves everything up to and including it alone, and is honoured', () => {
    let changed = 0
    for (let seed = 0; seed < 25; seed++) {
      const before = simulateMatch(coached(), seed)
      const q = decisions(before).find((e) => e.decision!.kind === 'PENALTY')
      if (!q) continue
      const choice = q.decision!.options.find((o) => o.id !== q.chosen)!.id
      const after = simulateMatch(coached([{ type: 'DECIDE', atSeq: q.seq, choice }]), seed)
      expect(shown(after.events, q.seq + 1)).toEqual(shown(before.events, q.seq + 1))
      expect(after.events[q.seq].chosen).toBe(choice)
      if (after.events[q.seq + 1].commentary !== before.events[q.seq + 1].commentary) changed++
    }
    expect(changed).toBeGreaterThan(5)
  })

  it('taking the two puts the kicker on the tee next', () => {
    let seen = 0
    for (let seed = 0; seed < 25; seed++) {
      const q = decisions(simulateMatch(coached(), seed)).find((e) => e.decision!.kind === 'PENALTY')
      if (!q) continue
      const after = simulateMatch(coached([{ type: 'DECIDE', atSeq: q.seq, choice: 'GOAL' }]), seed)
      expect(after.events[q.seq + 1].decision?.shot?.kind).toBe('PENALTY_GOAL')
      expect(['PENALTY_GOAL', 'PENALTY_GOAL_MISS']).toContain(after.events[q.seq + 2].type)
      seen++
    }
    expect(seen).toBeGreaterThan(5)
  })
})

describe('the coach’s box: shots at goal', () => {
  const OUTCOMES = ['CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL', 'TURNOVER_DOWNTOWN']
  const landed = (e: MatchEvent) => e.type === 'PENALTY_GOAL' || e.type === 'FIELD_GOAL' || e.reason === 'made'

  it('between the posts is always good, wide never is, and nothing already shown moves', () => {
    const kinds = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const before = simulateMatch(coached(), seed)
      for (const q of decisions(before).filter((e) => e.decision!.kind === 'STRIKE')) {
        kinds.add(q.decision!.shot!.kind)
        for (const choice of ['IN', 'WIDE']) {
          const after = simulateMatch(coached([{ type: 'DECIDE', atSeq: q.seq, choice }]), seed)
          expect(shown(after.events, q.seq + 1)).toEqual(shown(before.events, q.seq + 1))
          const outcome = after.events.slice(q.seq + 1).find((e) => OUTCOMES.includes(e.type))!
          expect(landed(outcome)).toBe(choice === 'IN')
        }
      }
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['CONVERSION', 'PENALTY_GOAL']))
  })

  it('only Queensland’s kicks are yours', () => {
    for (let seed = 0; seed < 30; seed++) {
      const { events } = simulateMatch(coached(), seed)
      const mine = events.filter((e) => e.type === 'CONVERSION' && e.side === 'QLD').length
      expect(decisions({ events } as MatchResult).filter((e) => e.decision!.shot?.kind === 'CONVERSION')).toHaveLength(mine)
    }
  })
})

describe('the coach’s box: one man to beat', () => {
  const breaks = (r: MatchResult) => decisions(r).filter((e) => e.decision!.kind === 'AWAY')

  it('is asked at both ends, now and then, about whoever is really the last man', () => {
    const sides = new Set<string>()
    let asked = 0
    for (let seed = 0; seed < 40; seed++) {
      const r = simulateMatch(coached(), seed)
      for (const q of breaks(r)) {
        asked++
        sides.add(q.decision!.away!.side)
        expect(q.decision!.away!.side).toBe(q.live!.possession)
        expect(q.decision!.read).not.toMatch(/[{}]/)
        // Left to themselves, it's the play it always was.
        expect(['TRY', 'LINE_BREAK']).toContain(r.events[q.seq + 1].type)
        expect(r.events[q.seq + 1].reason).toBeUndefined()
      }
    }
    expect([...sides].sort()).toEqual(['NSW', 'QLD'])
    expect(asked / 40).toBeLessThan(6)
  })

  it('whatever you call, nothing already shown moves, and a lost race to the kick is their ball', () => {
    let lostRaces = 0
    for (let seed = 0; seed < 30; seed++) {
      const before = simulateMatch(coached(), seed)
      for (const q of breaks(before)) {
        for (const { id } of q.decision!.options) {
          const { events } = simulateMatch(coached([{ type: 'DECIDE', atSeq: q.seq, choice: id }]), seed)
          expect(shown(events, q.seq + 1)).toEqual(shown(before.events, q.seq + 1))
          const next = events[q.seq + 1]
          expect(['TRY', 'LINE_BREAK']).toContain(next.type)
          expect(next.commentary).not.toMatch(/[{}]/)
          if (id === 'CHIP' && next.type === 'LINE_BREAK') {
            lostRaces++
            expect(events[q.seq + 2].type).toBe('TURNOVER_DOWNTOWN')
            expect(events.slice(q.seq + 3).find((e) => e.type !== 'DECISION' && e.type !== 'COLOR')!.live!.possession).toBe('NSW')
          }
        }
      }
    }
    expect(lostRaces).toBeGreaterThan(5)
  })

  it('a good read helps your side, a bad one hurts it, and a guess is worth next to nothing', () => {
    for (const odds of [0.3, 0.5, 0.7]) {
      expect(awayOdds(odds, 'BACK', 'BACK')).toBeGreaterThan(odds)
      expect(awayOdds(odds, 'PASS', 'BACK')).toBeLessThan(odds)
      expect(awayOdds(odds, 'STALL', 'STALL')).toBeLessThan(odds)
      expect(awayOdds(odds, 'RUSH', 'STALL')).toBeGreaterThan(odds)
      expect(awayOdds(odds, 'PLAY_ON', 'BACK')).toBe(odds)
      const guess = (awayOdds(odds, 'BACK', 'BACK') + 2 * awayOdds(odds, 'BACK', 'PASS')) / 3
      expect(Math.abs(guess - odds)).toBeLessThan(0.08)
    }
  })
})

describe('the coach’s box: QUEENSLANDER!', () => {
  it('goes up once, at the next play, and changes nothing before it', () => {
    for (let seed = 0; seed < 25; seed++) {
      const before = simulateMatch(coached(), seed)
      const at = Math.floor(before.events.length / 2)
      const after = simulateMatch(coached([{ type: 'RALLY', atSeq: at }, { type: 'RALLY', atSeq: at + 40 }]), seed)
      expect(shown(after.events, at)).toEqual(shown(before.events, at))
      const cries = after.events.filter((e) => e.type === 'RALLY')
      expect(cries).toHaveLength(1)
      expect(cries[0].seq).toBeGreaterThanOrEqual(at)
    }
  })

  it('bites hardest with their backs to the wall', () => {
    expect(rallyStrength(60)).toBe(rallyStrength(0))
    expect(rallyStrength(-20)).toBeGreaterThan(rallyStrength(0))
    expect(rallyStrength(-40)).toBeGreaterThan(rallyStrength(-20))
    expect(rallyStrength(-100)).toBe(rallyStrength(-40))
  })
})

describe('the coach’s box: substitutions', () => {
  it('a called sub happens, costs an interchange, and the man is really on', () => {
    for (let seed = 0; seed < 15; seed++) {
      const before = simulateMatch(coached(), seed)
      const snap = before.bench.find((b) => b.minute >= 15 && b.bench.some((p) => p.usable))!
      const on = snap.bench.find((p) => p.usable)!
      const off = snap.onField.find((p) => p.slot === 'PL')!
      const at = snap.seq
      const after = simulateMatch(coached([{ type: 'SUB', atSeq: at, offId: off.id, onId: on.id }]), seed)
      const sub = after.events.find((e) => e.type === 'INTERCHANGE' && e.seq >= at && e.playerOn?.id === on.id)
      expect(sub?.playerOff?.id).toBe(off.id)
      const next = after.bench.find((b) => b.seq > at)!
      expect(next.onField.map((p) => p.id)).toContain(on.id)
      expect(next.onField.map((p) => p.id)).not.toContain(off.id)
      expect(next.interchangesLeft).toBeLessThan(snap.interchangesLeft)
    }
  })

  it('never exceeds the cap and never duplicates a man, however hard you mash the button', () => {
    for (let seed = 0; seed < 10; seed++) {
      const base = simulateMatch(coached(), seed)
      const calls: CoachCall[] = base.bench.slice(3, 60).flatMap((b) =>
        b.bench.slice(0, 1).map((p) => ({ type: 'SUB' as const, atSeq: b.seq, offId: b.onField[7].id, onId: p.id })),
      )
      const r = simulateMatch(coached(calls), seed)
      for (const b of r.bench) {
        expect(b.interchangesLeft).toBeGreaterThanOrEqual(0)
        const ids = b.onField.map((p) => p.id)
        expect(new Set(ids).size).toBe(ids.length)
      }
    }
  })
})

describe('golden point', () => {
  it('level at eighty always goes to golden point, and next score ends it', () => {
    let seen = 0
    const blues = bluesById('classic')
    const nsw: SelectedTeam = { side: 'NSW', lineup: blues.lineup, kickerId: blues.kickerId, edgeThreats: [] }
    // Two copies of the same side: as level as Origin gets.
    const mirror = Object.fromEntries(
      Object.entries(blues.lineup).map(([pos, p]) => [pos, { ...p, id: `q-${p.id}` }]),
    ) as typeof blues.lineup
    const qld: SelectedTeam = { side: 'QLD', lineup: mirror, kickerId: `q-${blues.kickerId}` }
    // Rare by nature: scan until we've watched three of them.
    for (let seed = 0; seed < 900 && seen < 3; seed++) {
      const r = simulateMatch({ qld, nsw }, seed)
      const gp = r.events.find((e) => e.type === 'GOLDEN_POINT')
      if (!gp) {
        expect(r.winner).not.toBe('DRAW')
        continue
      }
      seen++
      expect(gp.score.qld).toBe(gp.score.nsw)
      const scores = r.events.slice(gp.seq).map((e) => `${e.score.qld}-${e.score.nsw}`)
      expect(new Set(scores).size).toBeLessThanOrEqual(2)
    }
    expect(seen).toBe(3)
  })
})

describe('honest odds', () => {
  it('further out, wider and a worse boot are all harder', () => {
    const good = makePlayer('Boot', 80, {})
    const kick = { ...good, goalKicking: 90 }
    const hack = { ...good, goalKicking: 40 }
    expect(goalOdds(kick, 85, 'MIDDLE')).toBeGreaterThan(goalOdds(kick, 65, 'MIDDLE'))
    expect(goalOdds(kick, 85, 'MIDDLE')).toBeGreaterThan(goalOdds(kick, 85, 'LEFT'))
    expect(goalOdds(kick, 85, 'MIDDLE')).toBeGreaterThan(goalOdds(hack, 85, 'MIDDLE'))
  })
})

describe('the coach’s box: reading the moment', () => {
  it('a fresh bounce after a decision leaves everything before it alone', () => {
    for (let seed = 0; seed < 15; seed++) {
      const before = simulateMatch(coached(), seed)
      const q = decisions(before)[2]
      if (!q) continue
      const setup = { ...defaultSetup(), coaching: { plan: DEFAULT_PLAN, calls: [], rebounce: { atSeq: q.seq, seed: 99 } } }
      const after = simulateMatch(setup, seed)
      expect(shown(after.events, q.seq + 1)).toEqual(shown(before.events, q.seq + 1))
    }
  })

  it('every clue points at an option that is on the card', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const e of decisions(simulateMatch(coached(), seed))) {
        const d = e.decision!
        expect(d.read ?? '').not.toMatch(/[{}]/)
        if (d.on) expect(d.options.map((o) => o.id)).toContain(d.on)
        if (d.kind === 'LAST_TACKLE' || d.kind === 'TEAM_TALK') expect(d.on).toBeTruthy()
      }
    }
  })

  it('kicking where the space is comes off far more often than kicking where it isn’t', () => {
    const rate = (type: 'GRUBBER' | 'CROSS_FIELD' | 'BOMB', on: string) => {
      const rng = makeRng(7)
      let good = 0
      for (let i = 0; i < 4000; i++) {
        const o = resolveKick(rng, type, { fieldPosition: 88, kickSkill: 70, catcherHands: 78, catcherSpeed: 84, read: readEdge(type, on) })
        if (o.kind === 'CHASE_TRY' || o.kind === 'REGAIN') good++
      }
      return good / 4000
    }
    for (const type of ['GRUBBER', 'CROSS_FIELD', 'BOMB'] as const) {
      expect(rate(type, type)).toBeGreaterThan(rate(type, 'RUN') + 0.15)
    }
  })

  it('a talk that fits the half does more than one that doesn’t', () => {
    expect(talkEffect('FIRE_UP', true).attack).toBeGreaterThan(talkEffect('FIRE_UP', false).attack)
    expect(talkEffect('TIGHTEN', true).defence).toBeGreaterThan(talkEffect('TIGHTEN', false).defence)
    expect(talkEffect('CALM', true).error).toBeLessThan(talkEffect('CALM', false).error)
    expect(shedRead({ lead: -10, errors: 2, theirErrors: 2, triesAgainst: 3 }).on).toBe('FIRE_UP')
    expect(shedRead({ lead: -10, errors: 7, theirErrors: 2, triesAgainst: 3 }).on).toBe('CALM')
    expect(shedRead({ lead: 12, errors: 2, theirErrors: 4, triesAgainst: 0 }).on).toBe('TIGHTEN')
  })
})
