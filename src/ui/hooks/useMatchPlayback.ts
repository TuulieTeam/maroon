import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CoachCall, MatchEvent, MatchEventType, MatchResult, Strike } from '../../engine'
import { playFixture } from '../../match/fixture'
import type { Fixture } from '../../match/fixture'

export type PlaybackSpeed = 1 | 2 | 4

/**
 * How long each kind of moment is held on screen at 1x, in ms. Paced by MOMENT, not by the match
 * clock: the old clock pacing showed three plays in half a second, then nothing.
 */
const HOLD: Partial<Record<MatchEventType, number>> = {
  KICKOFF: 1600,
  TRY: 2600,
  CONVERSION: 1700,
  PENALTY_GOAL: 1900,
  PENALTY_GOAL_MISS: 1800,
  FIELD_GOAL: 2400,
  LINE_BREAK: 1150,
  KICK: 1050,
  FORTY_TWENTY: 1500,
  DROP_OUT: 1100,
  PENALTY: 1000,
  ERROR: 1000,
  SIN_BIN: 1900,
  SEND_OFF: 2400,
  HIA_FAIL: 1500,
  COLOR: 1500,
  TACTICS: 1700,
  CHALLENGE_WON: 2200,
  CHALLENGE_LOST: 2000,
  GOLDEN_POINT: 2600,
  RALLY: 2600,
  HALF_TIME: 900,
}
const DEFAULT_HOLD = 620

/** The clutch crawl: a one-score game slows as the clock dies, a decided one hurries home. */
function drama(e: MatchEvent): number {
  const margin = Math.abs(e.score.qld - e.score.nsw)
  if (margin <= 6 && e.minute >= 75) return 1.45
  if (margin <= 6 && e.minute >= 65) return 1.2
  if (margin >= 24 && e.minute >= 60) return 0.7
  return 1
}

/** What "jump ahead" stops at. */
const BIG = new Set<MatchEventType>(['TRY', 'FIELD_GOAL', 'PENALTY_GOAL', 'HALF_TIME', 'GOLDEN_POINT', 'SEND_OFF', 'SIN_BIN', 'FULL_TIME'])

/** Every way a shot at goal can finish. A missed field goal is just a handover. */
const SHOT_ENDS = new Set<MatchEventType>(['CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL', 'TURNOVER_DOWNTOWN'])

const SPEED_KEY = 'maroon.speed.v1'
function loadSpeed(): PlaybackSpeed {
  try {
    const n = Number(localStorage.getItem(SPEED_KEY))
    return n === 2 || n === 4 ? n : 1
  } catch {
    return 1
  }
}

export interface MatchPlayback {
  result: MatchResult
  calls: CoachCall[]
  revealed: MatchEvent[]
  current: MatchEvent
  done: boolean
  paused: boolean
  speed: PlaybackSpeed
  /** The question on the table, when the coach is taking them. The match waits. */
  asking: MatchEvent | null
  setSpeed: (s: PlaybackSpeed) => void
  setPaused: (p: boolean) => void
  /** Issue a standing order from this moment on. */
  order: (make: (atSeq: number) => CoachCall) => void
  /** `through` shows everything up to that event at once, for an outcome that's already been seen. */
  answer: (choice: string, through?: number) => void
  /** How a kick struck this way will finish, and the event that says so. */
  foresee: (strike: Strike) => { made: boolean; seq: number }
  jumpAhead: () => void
  skipToEnd: () => void
}

/**
 * Plays a match AND lets it be coached. The engine is deterministic, so every call simply re-runs the
 * match from the top with that call added: what's been shown stays identical, only the future moves.
 */
export function useMatchPlayback(fixture: Fixture, takeCalls: boolean, takeKicks: boolean): MatchPlayback {
  const [{ calls, result }, setGame] = useState(() => ({ calls: [] as CoachCall[], result: playFixture(fixture, []) }))
  const [count, setCount] = useState(1)
  const [speed, setSpeedState] = useState<PlaybackSpeed>(loadSpeed)
  const [paused, setPaused] = useState(false)
  const [answered, setAnswered] = useState<ReadonlySet<number>>(() => new Set())
  const timer = useRef<number | null>(null)

  const events = result.events
  const shown = Math.min(count, events.length)
  const revealed = useMemo(() => events.slice(0, shown), [events, shown])
  const current = events[shown - 1]
  const done = shown >= events.length
  const stopsFor = useCallback(
    (e: MatchEvent) => e.type === 'DECISION' && (e.decision?.kind === 'STRIKE' ? takeKicks : takeCalls),
    [takeCalls, takeKicks],
  )
  const asking = stopsFor(current) && !answered.has(current.seq) ? current : null

  useEffect(() => {
    if (done || paused || asking) return
    // A question the assistant is handling has nothing to look at: straight on to what happened.
    const silent = current.type === 'DECISION'
    const hold = silent ? 0 : (HOLD[current.type] ?? DEFAULT_HOLD) * drama(current)
    const floor = silent ? 0 : BIG.has(current.type) ? 700 : 150
    timer.current = window.setTimeout(() => setCount((c) => c + 1), Math.max(floor, hold / speed))
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    }
  }, [current, done, paused, asking, speed])

  /** Re-run the match with a call added. What's been shown keeps its very objects, so nothing on screen replays. */
  const recoach = useCallback(
    (atSeq: number, amend: (calls: CoachCall[]) => CoachCall[]) => {
      setGame((prev) => {
        const calls = amend(prev.calls)
        const next = playFixture(fixture, calls)
        return { calls, result: { ...next, events: [...prev.result.events.slice(0, atSeq), ...next.events.slice(atSeq)] } }
      })
    },
    [fixture],
  )

  const setSpeed = useCallback((s: PlaybackSpeed) => {
    setSpeedState(s)
    try {
      localStorage.setItem(SPEED_KEY, String(s))
    } catch {
      // Speed just won't be remembered.
    }
  }, [])

  const order = useCallback(
    (make: (atSeq: number) => CoachCall) => {
      const next = make(shown)
      recoach(shown, (prev) => {
        // Two plans before the next play: only the last one counts.
        const kept = next.type === 'PLAN' ? prev.filter((c) => !(c.type === 'PLAN' && c.atSeq === next.atSeq)) : prev
        return [...kept, next]
      })
    },
    [shown, recoach],
  )

  const answer = useCallback(
    (choice: string, through?: number) => {
      if (!asking) return
      const seq = asking.seq
      recoach(seq, (prev) => [...prev, { type: 'DECIDE', atSeq: seq, choice }])
      setAnswered((prev) => new Set(prev).add(seq))
      setCount((c) => (through === undefined ? c + 1 : through + 1))
    },
    [asking, recoach],
  )

  const foresee = useCallback(
    (strike: Strike) => {
      const from = asking?.seq ?? 0
      const { events } = playFixture(fixture, [...calls, { type: 'DECIDE', atSeq: from, choice: strike }])
      const end = events.find((e) => e.seq > from && SHOT_ENDS.has(e.type))
      const made = end?.type === 'PENALTY_GOAL' || end?.type === 'FIELD_GOAL' || end?.reason === 'made'
      return { made, seq: end?.seq ?? from + 1 }
    },
    [asking, calls, fixture],
  )

  const jumpAhead = useCallback(() => {
    let i = shown
    while (i < events.length - 1 && !BIG.has(events[i].type) && !stopsFor(events[i])) i++
    setPaused(false)
    setCount(i + 1)
  }, [events, shown, stopsFor])

  const skipToEnd = useCallback(() => {
    setPaused(false)
    setCount(events.length)
  }, [events.length])

  return {
    result, calls, revealed, current, done, paused, speed, asking,
    setSpeed, setPaused, order, answer, foresee, jumpAhead, skipToEnd,
  }
}
