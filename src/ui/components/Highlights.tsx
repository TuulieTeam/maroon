import { useEffect, useRef } from 'react'
import { blueCrowdAt } from '../crowd'
import { useGround } from '../ground/useGround'
import type { Replay } from '../hooks/useReplay'
import type { Venue } from '../../engine'
import { Icon } from './Icon'
import { PitchView } from './PitchView'
import { Scoreboard } from './Scoreboard'
import './Highlights.css'

/** Every score worth watching again. Press one and it happens again, right where it happened. */
export function Highlights({ replay }: { replay: Replay }) {
  // Back to the one you were watching, not to the top of the page.
  const listRef = useRef<HTMLOListElement>(null)
  const watched = useRef<number | null>(null)
  useEffect(() => {
    if (replay.at === null && watched.current !== null) listRef.current?.querySelectorAll('button')[watched.current]?.focus({ preventScroll: true })
    watched.current = replay.at
  }, [replay.at])
  return (
    <section className="highlights" aria-labelledby="highlights-title">
      <div className="highlights-head">
        <h2 id="highlights-title">Highlights</h2>
        <button type="button" className="btn-ghost" onClick={() => replay.watch(0)}>Watch them all</button>
      </div>
      <ol ref={listRef} className="highlights-list">
        {replay.clips.map((c, i) => (
          <li key={c.events.at(-1)!.seq}>
            <button type="button" className={c.side.toLowerCase()} onClick={() => replay.watch(i)}>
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

/** What's over the grass while one's on: the score as it was, the call, and a way out. */
export function ReplayView({ replay, venue, wet }: { replay: Replay; venue: Venue | undefined; wet: boolean }) {
  const { clips, at, event, watch, stop } = replay
  const ground = useGround()
  const stopRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    stopRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stop])
  if (at === null || !event) return null
  return (
    <>
      <header className="scene-top replay-top">
        <Scoreboard current={event} />
      </header>
      {!ground && <PitchView event={event} speed={1} venueName={venue?.stadium ?? ''} blueCrowd={blueCrowdAt(venue)} wet={wet} />}
      <footer className="scene-row">
        <p className={`live-caption ${event.type === 'TRY' ? 'try' : ''} ${event.side.toLowerCase()}`} role="status">{event.commentary}</p>
        <div className="scene-actions">
          <button ref={stopRef} type="button" className="hud-btn" onClick={stop}>Stop</button>
          {at < clips.length - 1 && (
            <button type="button" className="hud-btn" aria-label="Next one" title="Next one" onClick={() => watch(at + 1)}><Icon name="next" /></button>
          )}
        </div>
      </footer>
    </>
  )
}
