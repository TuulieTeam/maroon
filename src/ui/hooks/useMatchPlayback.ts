import { useCallback, useEffect, useRef, useState } from 'react'
import type { MatchEvent, MatchResult } from '../../engine'

export type PlaybackSpeed = 1 | 2 | 4

/** Roughly one real second per game minute at 1x, with small jitter so it isn't metronomic. */
const MS_PER_GAME_MINUTE = 1000

/**
 * Tension-aware cadence: the ticker breathes with the match instead of metronoming through it.
 * A one-score game slows down as the clock dies (the clutch crawl), a decided game hurries through
 * garbage time, and the feed holds a beat after a match-turning moment before the next line lands.
 * Purely presentational — the engine's events are untouched.
 */
const TENSION = {
  closeMargin: 6, // one converted try — "anyone's game"
  clutchFromMin: 65,
  clutchMult: 1.35,
  dagger: { fromMin: 75, mult: 1.6 }, // the last five of a close one crawl
  garbage: { fromMin: 60, margin: 24, mult: 0.75 }, // a decided game stops wasting your night
  lingerMs: 900, // the pause a big moment earns before the feed moves on
} as const

/** Moments the feed lets breathe: scores, cards, and a man failing his HIA. */
const LINGER_AFTER = new Set(['TRY', 'FIELD_GOAL', 'SIN_BIN', 'SEND_OFF', 'HIA_FAIL'])

export interface PlaybackState {
  revealed: MatchEvent[]
  current: MatchEvent | null
  done: boolean
  paused: boolean
  speed: PlaybackSpeed
  setSpeed: (s: PlaybackSpeed) => void
  skipToEnd: () => void
  pause: () => void
  resume: () => void
}

export function useMatchPlayback(result: MatchResult): PlaybackState {
  const [count, setCount] = useState(1)
  const [speed, setSpeed] = useState<PlaybackSpeed>(1)
  const [paused, setPaused] = useState(false)
  const timer = useRef<number | null>(null)

  const events = result.events
  const done = count >= events.length

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  useEffect(() => {
    if (done || paused) {
      clearTimer()
      return
    }
    const prev = events[count - 1]
    const next = events[count]
    const gameMinutesGap = Math.max(0.2, (next?.minute ?? prev.minute) - prev.minute)
    const jitter = 0.75 + Math.random() * 0.5

    // The drama multiplier reads the match as it stands: the clock about to tick and the margin on
    // the board. Close + late stretches every beat; a blowout compresses them.
    const minute = next?.minute ?? prev.minute
    const margin = Math.abs(prev.score.qld - prev.score.nsw)
    const drama =
      margin <= TENSION.closeMargin && minute >= TENSION.dagger.fromMin
        ? TENSION.dagger.mult
        : margin <= TENSION.closeMargin && minute >= TENSION.clutchFromMin
          ? TENSION.clutchMult
          : margin >= TENSION.garbage.margin && minute >= TENSION.garbage.fromMin
            ? TENSION.garbage.mult
            : 1

    const baseDelay = (Math.min(2.2, gameMinutesGap) || 0.6) * MS_PER_GAME_MINUTE * jitter * drama
    // A try / card / failed HIA earns a held beat before the next line — even at higher speeds the
    // moment gets SOME air (bunched same-minute events otherwise machine-gun at the floor).
    const floor = LINGER_AFTER.has(prev.type) ? Math.max(220, TENSION.lingerMs / speed) : 180
    const delay = Math.max(floor, baseDelay / speed)

    timer.current = window.setTimeout(() => {
      setCount((c) => Math.min(events.length, c + 1))
    }, delay)

    return clearTimer
  }, [count, done, events, speed, paused])

  useEffect(() => clearTimer, [])

  const skipToEnd = useCallback(() => {
    clearTimer()
    setPaused(false)
    setCount(events.length)
  }, [events.length])

  const pause = useCallback(() => setPaused(true), [])
  const resume = useCallback(() => setPaused(false), [])

  const revealed = events.slice(0, count)
  return {
    revealed,
    current: revealed[revealed.length - 1] ?? null,
    done,
    paused,
    speed,
    setSpeed,
    skipToEnd,
    pause,
    resume,
  }
}
