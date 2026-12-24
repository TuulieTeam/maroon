import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MatchEvent, MatchResult } from '../../engine'
import type { Fixture } from '../../match/fixture'
import { highlights } from '../../match/highlights'
import type { Clip } from '../../match/highlights'
import { blueCrowdAt } from '../crowd'
import { applyChange, numbersOf, startersOf } from '../ground/play'
import { useGround } from '../ground/useGround'
import { MatchSound, loadMuted } from '../sound'

export interface Replay {
  clips: Clip[]
  /** Which one's on, and the play it's up to. */
  at: number | null
  event: MatchEvent | null
  watch: (clip: number) => void
  stop: () => void
}

/** How long each play gets, and the score itself. */
const PLAY = 950
const SCORE = 2900

/** The tries again, because you'd watch them again. On the ground itself, when there is one. */
export function useReplay(result: MatchResult, fixture: Fixture): Replay {
  const { setup } = fixture
  const clips = useMemo(() => highlights(result), [result])
  const [at, setAt] = useState<{ clip: number; frame: number } | null>(null)
  const sound = useRef<MatchSound | null>(null)
  const ground = useGround()
  const clip = at ? clips[at.clip] : null
  const event = at && clip ? clip.events[at.frame] : null

  const stop = useCallback(() => {
    sound.current?.stop()
    sound.current = null
    setAt(null)
  }, [])
  const watch = (index: number) => {
    if (!sound.current) {
      sound.current = new MatchSound(blueCrowdAt(setup.series?.venue))
      sound.current.start(loadMuted(), setup.wet === true)
    }
    setAt({ clip: index, frame: 0 })
  }
  useEffect(() => () => sound.current?.stop(), [])

  // Whoever was out there at the time, not whoever finished the match.
  const first = clip?.events[0].seq
  const onField = useMemo(() => {
    if (first === undefined) return null
    const numbers = { QLD: numbersOf(setup.qld), NSW: numbersOf(setup.nsw) }
    return result.events.slice(0, first + 1).reduce((on, e) => applyChange(on, e, numbers), startersOf(setup.qld, setup.nsw))
  }, [first, result, setup])
  useLayoutEffect(() => {
    if (event && onField) ground?.play(event, onField, 1)
  }, [ground, event, onField])

  useEffect(() => {
    if (!event || !at || !clip) return
    sound.current?.play(event)
    const last = at.frame === clip.events.length - 1
    const t = window.setTimeout(
      () => {
        if (!last) setAt({ clip: at.clip, frame: at.frame + 1 })
        else if (at.clip < clips.length - 1) setAt({ clip: at.clip + 1, frame: 0 })
        else stop()
      },
      last ? SCORE : PLAY,
    )
    return () => window.clearTimeout(t)
  }, [event, at, clip, clips, stop])

  return { clips, at: at?.clip ?? null, event, watch, stop }
}
