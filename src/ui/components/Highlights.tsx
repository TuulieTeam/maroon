import { useEffect, useMemo, useRef, useState } from 'react'
import type { MatchResult, Venue } from '../../engine'
import { highlights } from '../../match/highlights'
import { blueCrowdAt } from '../crowd'
import { MatchSound, loadMuted } from '../sound'
import { PitchView } from './PitchView'
import './Highlights.css'

/** The tries again, because you'd watch them again. */
export function Highlights({ result, venue, wet = false }: { result: MatchResult; venue: Venue | undefined; wet?: boolean }) {
  const clips = useMemo(() => highlights(result), [result])
  const [at, setAt] = useState<{ clip: number; frame: number } | null>(null)
  const sound = useRef<MatchSound | null>(null)
  const blueCrowd = blueCrowdAt(venue)
  const clip = at ? clips[at.clip] : null
  const event = at && clip ? clip.events[at.frame] : null

  useEffect(() => () => sound.current?.stop(), [])

  useEffect(() => {
    if (!event || !at || !clip) return
    sound.current?.play(event)
    const last = at.frame === clip.events.length - 1
    const t = window.setTimeout(
      () => {
        if (!last) setAt({ clip: at.clip, frame: at.frame + 1 })
        else if (at.clip < clips.length - 1) setAt({ clip: at.clip + 1, frame: 0 })
        else {
          sound.current?.stop()
          sound.current = null
          setAt(null)
        }
      },
      last ? 2900 : 950,
    )
    return () => window.clearTimeout(t)
  }, [event, at, clip, clips])

  if (clips.length === 0) return null

  const watch = (index: number) => {
    if (!sound.current) {
      sound.current = new MatchSound(blueCrowd)
      sound.current.start(loadMuted(), wet)
    }
    setAt({ clip: index, frame: 0 })
  }

  return (
    <section className="highlights" aria-labelledby="highlights-title">
      <div className="highlights-head">
        <h2 id="highlights-title">Highlights</h2>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            if (!at) return watch(0)
            sound.current?.stop()
            sound.current = null
            setAt(null)
          }}
        >
          {at ? 'Stop' : 'Watch them all'}
        </button>
      </div>
      {event && (
        <>
          <PitchView event={event} speed={1} venueName={venue?.stadium ?? ''} blueCrowd={blueCrowd} wet={wet} />
          <p className="highlights-call">{event.commentary}</p>
        </>
      )}
      <ol className="highlights-list">
        {clips.map((c, i) => (
          <li key={c.events.at(-1)!.seq}>
            <button type="button" className={c.side.toLowerCase()} aria-current={at?.clip === i || undefined} onClick={() => watch(i)}>
              <span>{c.minute}′</span>
              <span>
                {c.name}
                {c.what === 'Field goal' && ', field goal'}
              </span>
              <span>
                {c.events.at(-1)!.score.qld}–{c.events.at(-1)!.score.nsw}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
