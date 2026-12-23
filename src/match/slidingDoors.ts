import type { CoachCall, Score, Side } from '../engine'
import { playFixture } from './fixture'
import { readCount, readOf } from './reads'
import type { Read } from './reads'
import type { CoachLog, Fixture } from './fixture'

/**
 * Sliding doors: replay the match with ONE of your big calls flipped. Everything before the call is
 * the match you played; after it the assistant coach runs the box (your later calls belonged to a
 * match that no longer exists).
 *
 * One replay is a story, not a verdict: change anything and every later bounce changes too. So each
 * door also gets its odds, the same moment played out many times each way, and only those are allowed
 * to say whether the call was a good one.
 */
export interface SlidingDoor {
  seq: number
  minute: number
  title: string
  yourChoice: string
  yourCall: string
  otherChoice: string
  otherCall: string
  /** What the box could see, and whether you called what it pointed to. Absent when there was no tell. */
  read?: Read
  otherScore: Score
  otherWinner: Side | 'DRAW'
  /** How far the final margin moved toward you by making the call you made, in this one replay. */
  worth: number
  flipped: boolean
}

export interface OddsRequest {
  fixture: Fixture
  calls: CoachCall[]
  seq: number
  yours: string
  other: string
  runs: number
}

export interface CallOdds {
  seq: number
  runs: number
  yourWins: number
  otherWins: number
}

export const ODDS_RUNS = 100

/** Yields between calls so a phone keeps scrolling while it works. */
export async function slidingDoors(
  fixture: Fixture,
  log: CoachLog,
  limit = 3,
): Promise<{ doors: SlidingDoor[]; reads: { right: number; total: number } }> {
  const actual = playFixture(fixture, log.calls)
  const margin = actual.finalScore.qld - actual.finalScore.nsw
  const doors: SlidingDoor[] = []
  for (const call of log.calls) {
    if (call.type !== 'DECIDE') continue
    const event = actual.events[call.atSeq]
    // A shot at goal is a kick, not a call. "If only you'd kicked it" needs no replay.
    if (event?.type !== 'DECISION' || !event.decision || event.decision.kind === 'STRIKE') continue
    const mine = event.decision.options.find((o) => o.id === event.chosen)
    for (const other of event.decision.options) {
      if (other.id === event.chosen || !mine) continue
      await new Promise((resolve) => setTimeout(resolve, 0))
      const r = playFixture(fixture, upTo(log.calls, call.atSeq, other.id))
      doors.push({
        seq: call.atSeq,
        minute: event.minute,
        title: event.decision.title,
        yourChoice: mine.id,
        yourCall: mine.label,
        otherChoice: other.id,
        otherCall: other.label,
        read: readOf(event),
        otherScore: r.finalScore,
        otherWinner: r.winner,
        worth: margin - (r.finalScore.qld - r.finalScore.nsw),
        flipped: r.winner !== actual.winner,
      })
    }
  }
  // Calls that changed who won first, then the biggest swings. One door per call, and one per final score:
  // flip two calls close together and the match often settles back into the same future, told twice.
  doors.sort((a, b) => Number(b.flipped) - Number(a.flipped) || Math.abs(b.worth) - Math.abs(a.worth))
  const seen = new Set<number | string>()
  const best = doors
    .filter((d) => {
      const score = `${d.otherScore.qld}-${d.otherScore.nsw}`
      if (d.worth === 0 || seen.has(d.seq) || seen.has(score)) return false
      seen.add(d.seq).add(score)
      return true
    })
    .slice(0, limit)
    .sort((a, b) => a.minute - b.minute)
  return { doors: best, reads: readCount(actual.events, log.calls) }
}

/** Everything you'd called before this moment, then `choice`. */
function upTo(calls: CoachCall[], seq: number, choice: string): CoachCall[] {
  return [...calls.filter((c) => c.atSeq < seq), { type: 'DECIDE', atSeq: seq, choice }]
}

/** Play the rest of the match `runs` times each way, each pair sharing its luck. */
export function callOdds({ fixture, calls, seq, yours, other, runs }: OddsRequest): CallOdds {
  const odds: CallOdds = { seq, runs, yourWins: 0, otherWins: 0 }
  for (let i = 0; i < runs; i++) {
    const rebounce = { atSeq: seq, seed: (fixture.seed + (i + 1) * 0x9e3779b1) >>> 0 }
    if (playFixture(fixture, upTo(calls, seq, yours), rebounce).winner === 'QLD') odds.yourWins += 1
    if (playFixture(fixture, upTo(calls, seq, other), rebounce).winner === 'QLD') odds.otherWins += 1
  }
  return odds
}

/**
 * What the odds say about the call. A gap has to clear the noise in the sample (about two standard
 * errors) before we call it either way.
 */
export function judgeCall(o: CallOdds): 'good' | 'bad' | 'even' {
  const p = (o.yourWins + o.otherWins) / (2 * o.runs)
  const noise = 2 * Math.sqrt((2 * p * (1 - p)) / o.runs) * o.runs
  const gap = o.yourWins - o.otherWins
  if (Math.abs(gap) <= Math.max(noise, 5)) return 'even'
  return gap > 0 ? 'good' : 'bad'
}
