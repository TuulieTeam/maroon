import type { MatchEvent, MatchResult } from '../engine'

/** One moment worth seeing again: the plays that led to it, then the moment itself. */
export interface Clip {
  minute: number
  /** Who did it. */
  name: string
  side: MatchEvent['side']
  what: 'Try' | 'Field goal'
  events: MatchEvent[]
}

const MOST = 5
const LEAD_IN = 3
/** Talk, paperwork and substitutions: nothing to look at. */
const NOT_FOOTAGE = new Set<MatchEvent['type']>(['COLOR', 'DECISION', 'TACTICS', 'INTERCHANGE', 'RALLY', 'RESERVE_ACTIVATED', 'HIA_PASS', 'HIA_FAIL', 'SIN_BIN_RETURN'])
/** Play starts again after one of these, so a clip never reaches back past it. */
const RESTARTS = new Set<MatchEvent['type']>(['KICKOFF', 'HALF_TIME', 'GOLDEN_POINT', 'CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL', 'TURNOVER_DOWNTOWN'])

const leader = (e: MatchEvent | undefined) => Math.sign((e?.score.qld ?? 0) - (e?.score.nsw ?? 0))

/** The scores that mattered most, in the order they happened. */
export function highlights(result: MatchResult): Clip[] {
  const { events, iconicMoment } = result
  return events
    .filter((e) => (e.type === 'TRY' || e.type === 'FIELD_GOAL') && e.attacker)
    .map((e) => {
      const close = Math.abs(e.score.qld - e.score.nsw) <= 6
      const worth =
        (iconicMoment?.minute === e.minute && iconicMoment.playerId === e.attacker!.id ? 6 : 0) +
        (leader(e) !== leader(events[e.seq - 1]) ? 3 : 0) +
        (e.side === 'QLD' ? 2 : 0) +
        (e.minute >= 70 && close ? 3 : 0)
      return { e, worth }
    })
    .sort((a, b) => b.worth - a.worth || b.e.seq - a.e.seq)
    .slice(0, MOST)
    .sort((a, b) => a.e.seq - b.e.seq)
    .map(({ e }) => ({
      minute: e.minute,
      name: e.attacker!.name,
      side: e.side,
      what: e.type === 'TRY' ? 'Try' : 'Field goal',
      events: [...leadIn(events, e.seq), e],
    }))
}

function leadIn(events: MatchEvent[], seq: number): MatchEvent[] {
  const plays: MatchEvent[] = []
  for (let i = seq - 1; i >= 0 && plays.length < LEAD_IN && !RESTARTS.has(events[i].type); i--) {
    if (!NOT_FOOTAGE.has(events[i].type)) plays.unshift(events[i])
  }
  return plays
}
