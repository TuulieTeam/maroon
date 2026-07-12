import type { BluesTeamSheet } from '../data/bluesVariants'
import type { Player, Position } from '../data/types'
import { BENCH_POSITIONS, RESERVE_POSITIONS, STARTING_POSITIONS } from '../data/positions'
import { isAvailable } from './conditions'
import type { ConditionMap } from './types'

/**
 * The Blues cop the fortnight too. A NSW man ruled OUT or SUSPENDED by the between-games club round
 * (or a game-1 HIA / send-off) must not run out in the next game — this module re-seats the drawn
 * sheet so the ruled-out man drops to a reserve slot and the best available cover takes his jersey.
 *
 * Pure and deterministic: the same sheet + conditions always yield the same re-seating. A fully-fit
 * sheet is returned UNCHANGED (referential equality — the common path stays byte-identical). The
 * player never controls this; it is the Blues camp making the same forced calls the player faces.
 */

export interface NswVacancyChange {
  /** The matchday slot that lost its man. */
  position: Position
  outId: string
  outName: string
  inId: string
  inName: string
}

export interface AdjustedBluesSheet {
  sheet: BluesTeamSheet
  /** One entry per ruled-out MATCHDAY man: who he was, and who now wears his slot. */
  changes: NswVacancyChange[]
}

const overall = (p: Player) =>
  (p.attrs.attack + p.attrs.defence + p.attrs.speed + p.attrs.hands + p.attrs.composure) / 5

/** Best cover for a slot: natural fit first (same +8 nudge as autoSelect), then quality, then id. */
function coverScore(p: Player, pos: Position): number {
  return (p.naturalPositions.includes(pos) ? 8 : 0) + overall(p)
}

/**
 * Re-seat a Blues sheet around its unavailable men. Starting vacancies may promote from the bench
 * (their bench seat is then a vacancy too); bench vacancies fill from the reserves only. Ruled-out
 * men land in the vacated reserve seats. If cover ever runs dry (3+ simultaneous outs — practically
 * unreachable), the original man keeps his slot rather than fielding a hole.
 */
export function fillBluesVacancies(sheet: BluesTeamSheet, conditions: ConditionMap): AdjustedBluesSheet {
  const out = (p: Player) => !isAvailable(conditions[p.id])
  const matchday: Position[] = [...STARTING_POSITIONS, ...BENCH_POSITIONS]
  if (!matchday.some((pos) => out(sheet.lineup[pos]))) return { sheet, changes: [] }

  const seats: Record<Position, Player> = { ...sheet.lineup }
  const changes: NswVacancyChange[] = []
  // Vacancies process starting slots first — a bench promotion appends its own bench vacancy.
  const vacancies: Position[] = [
    ...STARTING_POSITIONS.filter((pos) => out(seats[pos])),
    ...BENCH_POSITIONS.filter((pos) => out(seats[pos])),
  ]
  const moved = new Set<string>()
  const recorded = new Set<string>()

  for (let i = 0; i < vacancies.length; i++) {
    const pos = vacancies[i]
    const isStartingSlot = STARTING_POSITIONS.includes(pos)
    // Cover pool: fit reserves always; fit bench men may step up into a STARTING slot only.
    const candidateSeats = [
      ...RESERVE_POSITIONS,
      ...(isStartingSlot ? BENCH_POSITIONS : []),
    ].filter((seat) => !out(seats[seat]) && !moved.has(seats[seat].id) && seat !== pos)
    const bestSeat = candidateSeats.sort(
      (a, b) =>
        coverScore(seats[b], pos) - coverScore(seats[a], pos) || seats[a].id.localeCompare(seats[b].id),
    )[0]
    if (!bestSeat) continue // cover ran dry — the original man keeps the slot (never field a hole)

    const cover = seats[bestSeat]
    const vacatedMan = seats[pos]
    seats[pos] = cover
    seats[bestSeat] = vacatedMan
    moved.add(cover.id)
    // Record each ruled-out man once, at the slot he actually lost — a cascading backfill
    // (out man parked on the bench, then swept to a reserve seat) is not a second story.
    if (out(vacatedMan) && !recorded.has(vacatedMan.id)) {
      recorded.add(vacatedMan.id)
      changes.push({ position: pos, outId: vacatedMan.id, outName: vacatedMan.name, inId: cover.id, inName: cover.name })
    }
    // Promoting a bench man leaves his (now reserve-seated out man's) old seat needing a look only
    // when the swap parked the OUT man on the bench — re-list that seat as a vacancy.
    if (BENCH_POSITIONS.includes(bestSeat) && out(seats[bestSeat])) vacancies.push(bestSeat)
  }

  const matchdayMen = matchday.map((pos) => seats[pos])
  // The tee changes hands if the named kicker no longer takes the field.
  const kickerId = matchdayMen.some((p) => p.id === sheet.kickerId)
    ? sheet.kickerId
    : [...matchdayMen].sort((a, b) => b.goalKicking - a.goalKicking || a.id.localeCompare(b.id))[0].id

  // Scouting honesty: a ruled-out danger man comes off the threat billing.
  const outNames = new Set(changes.map((c) => c.outName))
  const edgeThreats = sheet.edgeThreats.map((t) => ({
    ...t,
    dangerMen: t.dangerMen.filter((name) => !outNames.has(name)),
  }))

  return { sheet: { ...sheet, lineup: seats, kickerId, edgeThreats }, changes }
}
