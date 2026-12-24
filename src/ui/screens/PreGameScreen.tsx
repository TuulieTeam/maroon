import type { BackPage } from '../../coach'
import type { GamePlan, MatchResult } from '../../engine'
import type { SquadMoment } from '../../legends'
import { Forecast } from '../components/Forecast'
import { InTheSheds } from '../components/InTheSheds'
import { BackPagePanel } from '../components/BackPagePanel'
import { BroadcastPanel } from '../components/BroadcastPanel'
import { GusSpeech } from '../components/GusSpeech'
import { PlanPicker } from '../components/PlanPicker'
import { Wordmark } from '../components/Wordmark'
import './PreGameScreen.css'

interface PreGameScreenProps {
  result: MatchResult
  gameLabel: string
  venueName: string
  /** The series stakes for this game (e.g. "Must win to survive") — surfaced so a decider doesn't feel like an opener. */
  stakesLabel: string
  /** The morning paper's position on the coach's boldest selection call (series games only). */
  backPage?: BackPage | null
  plan: GamePlan
  onPlan: (plan: GamePlan) => void
  /** One line on where the Blues are soft and where they'll come at you. */
  scouting: string
  wet?: boolean
  /** First jerseys and big milestones (series games only). */
  moments?: SquadMoment[]
  onKickOff: () => void
}

export function PreGameScreen({ result, gameLabel, venueName, stakesLabel, backPage, plan, onPlan, scouting, wet = false, moments = [], onKickOff }: PreGameScreenProps) {
  return (
    <div className="app-shell pregame-screen">
      <Wordmark sub={gameLabel} />
      <header className="pregame-header">
        <p className="pregame-kicker">{gameLabel} · {venueName}</p>
        <h1 className="pregame-title">THE BUILD-UP</h1>
        <p className="pregame-sub">Set the plan, hear the desk out, then send them out.</p>
        <div className="pregame-stakes">{stakesLabel}</div>
      </header>

      <section className="pregame-plan" aria-labelledby="plan-title">
        <h2 id="plan-title">Your game plan</h2>
        <Forecast wet={wet} />
        <p>{scouting} You can change any of this from the box once they’re out there.</p>
        <PlanPicker plan={plan} onChange={onPlan} />
      </section>

      <InTheSheds moments={moments} />

      {backPage && <BackPagePanel page={backPage} />}

      <BroadcastPanel slot="preGame" segments={result.broadcast.preGame} />

      <GusSpeech speech={result.broadcast.preMatchSpeech} />

      <div className="pregame-actions">
        <button className="btn-primary pregame-kickoff" onClick={onKickOff}>
          KICK OFF
        </button>
      </div>
    </div>
  )
}
