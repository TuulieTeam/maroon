import { describe, expect, it } from 'vitest'
import { bluesById } from '../../data/bluesVariants'
import { BENCH_POSITIONS, POSITION_ORDER, STARTING_POSITIONS } from '../../data/positions'
import type { Position } from '../../data/types'
import { isAvailable } from '../conditions'
import { fillBluesVacancies } from '../nswVacancies'
import type { ConditionMap, InjuryKind } from '../types'

const MATCHDAY: Position[] = [...STARTING_POSITIONS, ...BENCH_POSITIONS]

/** Everyone in the sheet fit, except the listed ids. */
function conditionsWith(ruledOut: Record<string, InjuryKind> = {}): ConditionMap {
  const sheet = bluesById('classic')
  const map: ConditionMap = {}
  for (const p of Object.values(sheet.lineup)) {
    const kind = ruledOut[p.id] ?? 'fit'
    map[p.id] = { form: 50, injury: { kind, gamesOut: kind === 'fit' ? 0 : 1 } }
  }
  return map
}

describe('fillBluesVacancies', () => {
  it('returns the sheet untouched (same reference) when every matchday man is fit', () => {
    const sheet = bluesById('classic')
    const { sheet: adjusted, changes } = fillBluesVacancies(sheet, conditionsWith())
    expect(adjusted).toBe(sheet)
    expect(changes).toHaveLength(0)
  })

  it('never fields a ruled-out man and keeps all 21 seats distinct', () => {
    const sheet = bluesById('classic')
    const outMan = sheet.lineup.FB
    const conditions = conditionsWith({ [outMan.id]: 'out' })
    const { sheet: adjusted, changes } = fillBluesVacancies(sheet, conditions)

    for (const pos of MATCHDAY) {
      expect(isAvailable(conditions[adjusted.lineup[pos].id])).toBe(true)
    }
    const ids = POSITION_ORDER.map((pos) => adjusted.lineup[pos].id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(outMan.id) // he's still in the squad — parked, not vanished
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ position: 'FB', outId: outMan.id })
    expect(changes[0].inId).not.toBe(outMan.id)
  })

  it('a suspended man is a vacancy too', () => {
    const sheet = bluesById('classic')
    const banned = sheet.lineup.SRL
    const { sheet: adjusted, changes } = fillBluesVacancies(sheet, conditionsWith({ [banned.id]: 'suspended' }))
    expect(adjusted.lineup.SRL.id).not.toBe(banned.id)
    expect(changes.map((c) => c.outId)).toContain(banned.id)
  })

  it('hands the tee over when the named kicker is ruled out', () => {
    const sheet = bluesById('classic')
    const kicker = Object.values(sheet.lineup).find((p) => p.id === sheet.kickerId)!
    const conditions = conditionsWith({ [kicker.id]: 'out' })
    const { sheet: adjusted } = fillBluesVacancies(sheet, conditions)
    expect(adjusted.kickerId).not.toBe(sheet.kickerId)
    const fielded = MATCHDAY.map((pos) => adjusted.lineup[pos])
    expect(fielded.some((p) => p.id === adjusted.kickerId)).toBe(true)
    // The tee goes to the best boot left on the park.
    const bestGk = Math.max(...fielded.map((p) => p.goalKicking))
    expect(fielded.find((p) => p.id === adjusted.kickerId)!.goalKicking).toBe(bestGk)
  })

  it('a bench promotion cascades cleanly: one story per out man, bench backfilled', () => {
    const sheet = bluesById('classic')
    const outProp = sheet.lineup.PR
    const conditions = conditionsWith({ [outProp.id]: 'out' })
    const { sheet: adjusted, changes } = fillBluesVacancies(sheet, conditions)
    expect(changes).toHaveLength(1)
    for (const pos of MATCHDAY) {
      expect(isAvailable(conditions[adjusted.lineup[pos].id])).toBe(true)
    }
  })

  it('parks two simultaneous outs (the reserve seats absorb them) and stays deterministic', () => {
    const sheet = bluesById('classic')
    const outs = { [sheet.lineup.FB.id]: 'out' as const, [sheet.lineup.LK.id]: 'suspended' as const }
    const conditions = conditionsWith(outs)
    const one = fillBluesVacancies(sheet, conditions)
    const two = fillBluesVacancies(sheet, conditions)
    expect(two.sheet.lineup).toEqual(one.sheet.lineup)
    expect(two.changes).toEqual(one.changes)
    const ids = POSITION_ORDER.map((pos) => one.sheet.lineup[pos].id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const pos of MATCHDAY) {
      expect(isAvailable(conditions[one.sheet.lineup[pos].id])).toBe(true)
    }
    expect(one.changes.map((c) => c.outId).sort()).toEqual(Object.keys(outs).sort())
  })

  it('degrades gracefully when cover runs dry: three outs, only two reserve seats — never a hole', () => {
    const sheet = bluesById('classic')
    const outs = {
      [sheet.lineup.FB.id]: 'out' as const,
      [sheet.lineup.WL.id]: 'out' as const,
      [sheet.lineup.LK.id]: 'suspended' as const,
    }
    const conditions = conditionsWith(outs)
    const { sheet: adjusted } = fillBluesVacancies(sheet, conditions)
    const ids = POSITION_ORDER.map((pos) => adjusted.lineup[pos].id)
    expect(new Set(ids).size).toBe(ids.length) // 21 distinct men, always
    // At most one ruled-out man is left standing (21 seats − 19 matchday = 2 parking spots).
    const fieldedOut = MATCHDAY.filter((pos) => !isAvailable(conditions[adjusted.lineup[pos].id]))
    expect(fieldedOut.length).toBeLessThanOrEqual(1)
  })

  it('takes a ruled-out danger man off the scouting billing', () => {
    const sheet = bluesById('classic')
    const threatName = sheet.edgeThreats[0]?.dangerMen[0]
    const threatMan = Object.values(sheet.lineup).find((p) => p.name === threatName)
    if (!threatMan) return // sheet has no lineup-resident danger man — nothing to assert
    const { sheet: adjusted } = fillBluesVacancies(sheet, conditionsWith({ [threatMan.id]: 'out' }))
    expect(adjusted.edgeThreats[0].dangerMen).not.toContain(threatName)
  })
})
