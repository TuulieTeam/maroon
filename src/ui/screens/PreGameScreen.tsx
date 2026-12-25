import { useEffect, useRef, useState } from 'react'
import type { BackPage } from '../../coach'
import type { DefenceStyle, GamePlan, MatchResult, Venue } from '../../engine'
import type { SquadMoment } from '../../legends'
import { Forecast } from '../components/Forecast'
import { InTheSheds } from '../components/InTheSheds'
import { BackPagePanel } from '../components/BackPagePanel'
import { BroadcastPanel } from '../components/BroadcastPanel'
import { GusSpeech } from '../components/GusSpeech'
import { PlanPicker } from '../components/PlanPicker'
import { Scene } from '../components/Scene'
import { useBackdrop } from '../paper/backdropContext'
import { surname } from '../squad'
import './PreGameScreen.css'

interface PreGameScreenProps {
  result: MatchResult
  gameLabel: string
  venue: Venue
  /** The series stakes for this game (e.g. "Must win to survive") — surfaced so a decider doesn't feel like an opener. */
  stakesLabel: string
  /** The morning paper's position on the coach's boldest selection call (series games only). */
  backPage?: BackPage | null
  plan: GamePlan
  onPlan: (plan: GamePlan) => void
  /** One line on where the Blues are soft and where they'll come at you. */
  scouting: string
  /** How they defend. The scouting line says so too. */
  theirs: DefenceStyle
  wet?: boolean
  /** First jerseys and big milestones (series games only). */
  moments?: SquadMoment[]
  onKickOff: () => void
}

/** Room over their heads for two names before it's a crowd. */
const NAMED = 2

/**
 * The captain's run, on the night. The plan is laid out on the grass and the side walks through it as you
 * change your mind. Hang about and Gus gets going.
 */
export function PreGameScreen({ result, gameLabel, venue, stakesLabel, backPage, plan, onPlan, scouting, theirs, wet = false, moments = [], onKickOff }: PreGameScreenProps) {
  const { preGame, preMatchSpeech } = result.broadcast
  const named = moments
    .filter((m) => m.jersey <= 13)
    .slice(0, NAMED)
    .map((m) => ({ jersey: m.jersey, text: `${surname(m.name)}, ${m.kind === 'debut' ? 'first jersey' : (m.line.match(/^Game \d+/)?.[0] ?? 'big night').toLowerCase()}` }))
  const scout = (
    <>
      <Forecast wet={wet} />
      <p>{scouting}</p>
    </>
  )
  const view = useRef<HTMLDivElement>(null)
  useBackdrop(venue, wet, { mode: 'plan', plan, theirs, named }, view)

  return (
    <Scene
      name="pregame"
      view={view}
      header={
        <>
          <div className="scene-title">
            <h1>The build-up</h1>
            <p>{gameLabel}, {venue.stadium}</p>
          </div>
          <p className="scene-stakes">{stakesLabel}</p>
        </>
      }
      over={<TheAddress lines={[...preMatchSpeech.lines, 'Now go.']} />}
      caption={<div className="pregame-scout">{scout}</div>}
      tabs={[
        // The same as the line on screen, for when the screen's too short to have it there.
        { id: 'scout', label: 'Scout', body: <div className="pregame-scout">{scout}</div> },
        { id: 'desk', label: 'Desk', body: <BroadcastPanel slot="preGame" segments={preGame} /> },
        ...(backPage ? [{ id: 'paper', label: 'Paper', body: <BackPagePanel page={backPage} /> }] : []),
        ...(moments.length > 0 ? [{ id: 'sheds', label: 'Sheds', body: <InTheSheds moments={moments} /> }] : []),
        { id: 'gus', label: 'Gus', body: <GusSpeech speech={preMatchSpeech} /> },
      ]}
      actions={<button type="button" className="btn go pregame-kickoff" onClick={onKickOff}>Kick off</button>}
    >
      <section className="pregame-plan leaf paper" aria-label="Your game plan">
        <PlanPicker plan={plan} onChange={onPlan} />
        <p className="pregame-later">You can change any of this from the box once they’re out there.</p>
      </section>
    </Scene>
  )
}

/** He gives you a moment to yourself first. */
const PAUSE = 5000
/** Then long enough to read each line, and let it land. */
const lineTime = (line: string) => 2200 + line.length * 45

/** Phil Gould, over the PA, for anybody still standing there. The whole thing's in the box, so this is only for show. */
function TheAddress({ lines }: { lines: string[] }) {
  const [at, setAt] = useState(-1)
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const line = lines[at]
  const over = still || at >= lines.length
  const wait = at < 0 ? PAUSE : lineTime(line ?? '')
  useEffect(() => {
    if (over) return
    const t = window.setTimeout(() => setAt(at + 1), wait)
    return () => window.clearTimeout(t)
  }, [at, over, wait])
  return line ? <p key={at} className="pregame-gus" aria-hidden="true">{line}</p> : null
}
