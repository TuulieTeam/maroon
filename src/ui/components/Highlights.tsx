import { useEffect, useLayoutEffect, useRef } from 'react'
import { blueCrowdAt } from '../crowd'
import type { Replay } from '../hooks/useReplay'
import type { Fixture } from '../../match/fixture'
import { CutWord } from '../paper/Pic'
import { usePoster } from '../paper/usePoster'
import { surname } from '../squad'
import '../paper/paper.css'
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
        <h2 id="highlights-title" className="sr-only">Highlights</h2>
        <p>Every score, as it happened.</p>
        <button type="button" className="btn" onClick={() => replay.watch(0)}>Watch them all</button>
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

/** The match again, on the same poster: the score as it was, the call, and a way out. */
export function ReplayView({ replay, fixture }: { replay: Replay; fixture: Fixture }) {
  const { clips, at, event, onField, watch, stop } = replay
  const { venue } = fixture.setup.series ?? {}
  const { root, back, front, poster, broke } = usePoster({ blueCrowd: blueCrowdAt(venue), wet: fixture.setup.wet === true, gulls: venue?.id === 'MCG' })
  const stopRef = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (event && onField) poster?.play(event, onField, (_, name) => surname(name), 1)
  }, [poster, event, onField])
  useEffect(() => {
    stopRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stop])
  if (at === null || !event) return null
  const { score, commentary } = event
  return (
    <section ref={root} className="poster replay" aria-label="Highlights" data-mode="wide" data-long={commentary.length > 88 || undefined} data-vlong={commentary.length > 168 || undefined}>
      <canvas ref={back} aria-hidden="true" />
      <canvas ref={front} className="front" aria-hidden="true" />
      {broke && <p className="broke">The picture didn’t print. The words still did.</p>}
      <div className="brand" aria-hidden="true"><CutWord word="MAROON" /></div>
      <p className="corner left" aria-hidden="true"><b>Highlights</b>{at + 1} of {clips.length}</p>
      <div className="band">
        <div className="state">
          <b className="tally">Queensland {score.qld}<i>, </i><span>Blues {score.nsw}</span></b>
          <b className="whose">{event.minute}′</b>
        </div>
        <div className="linebox">
          <p className="say" role="status">{commentary}</p>
        </div>
        <div className="controls" role="group" aria-label="Highlights">
          <button ref={stopRef} type="button" className="b" onClick={stop}>Stop</button>
          {at < clips.length - 1 && <button type="button" className="b" onClick={() => watch(at + 1)}>Next one</button>}
        </div>
      </div>
      <div className="cry" hidden />
      <div className="slip" />
    </section>
  )
}
