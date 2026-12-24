import { originLabel } from '../../engine'
import type { PlayerOfMatch, SeriesContext } from '../../engine'
import { bluesById } from '../../data/bluesVariants'
import { buildShareCard } from '../../series'
import type { CareerSummary, SeriesState, WireLine } from '../../series'
import type { CoachEra } from '../../coach'
import type { Player } from '../../data/types'
import type { UseDaily } from '../../daily/useDaily'
import { THE_RECORD } from '../../dynasty'
import type { DynastyState, ShieldStreak } from '../../dynasty'
import type { FeatsLedger } from '../../feats'
import type { ScenarioDef, ScenarioLedger } from '../../scenarios'
import { DynastyTimeline } from '../components/DynastyTimeline'
import { ScenarioBrowser } from '../components/ScenarioBrowser'
import { TheChase } from '../components/TheChase'
import { TheEight } from '../components/TheEight'
import { hubSpotlight } from '../hubOrder'
import { SeriesScoreboard } from '../components/SeriesScoreboard'
import { ClubFormReport } from '../components/ClubFormReport'
import { NewsWirePanel } from '../components/NewsWirePanel'
import { ShareCard } from '../components/ShareCard'
import type { Book } from '../../legends'
import { CareerLedger } from '../components/CareerLedger'
import { HonoursBoard } from '../components/HonoursBoard'
import { DailyPanel } from '../components/DailyPanel'
import { FeatCabinet } from '../components/FeatCabinet'
import { HotSeat } from '../components/HotSeat'
import { STAKES_SHORT } from '../seriesStakes'
import { FlatGround } from '../components/FlatGround'
import { Scene } from '../components/Scene'
import type { SceneTab } from '../components/Scene'
import { useStage } from '../ground/useGround'
import './SeriesHubScreen.css'

interface SeriesHubScreenProps {
  state: SeriesState
  currentContext: SeriesContext
  wet: boolean
  /** All-time career totals across finished series. */
  careerSummary: CareerSummary
  /** The series MVP, available only when the series is complete and the POTMs were seen this session. */
  seriesMvp: PlayerOfMatch | null
  /** Back to the front gate. */
  onMenu: () => void
  /** Pick the side for the next game (or the dead rubber). */
  onPick: () => void
  /** Close out a clinched series without playing the dead rubber. */
  onSkipDeadRubber: () => void
  /** End the season: run the off-season (aging, retirements) and open the next year's campaign. */
  onRunOffseason: () => void
  /** The off-season has already been run for this series (the page was reloaded part-way through it). */
  seasonClosed?: boolean
  /** The dynasty's calendar + archive — drives the year strip. */
  dynasty: DynastyState
  book: Book
  /** The current year's resolved roster (feeds the form guide). */
  roster: Player[]
  /** The Daily Origin — today's challenge, today's result (if played), and the streak read. */
  daily: UseDaily
  onPlayDaily: () => void
  /** The trophy cabinet. */
  featsLedger: FeatsLedger
  /** This Day in Origin — the scenario library's conquest history. */
  scenarioLedger: ScenarioLedger
  onPlayScenario: (def: ScenarioDef) => void
  /** Feats FIRST-earned by the just-finished series — bragged on the share card. */
  newFeatNames: string[]
  /** The coach's hot-seat index (0–100) and whoever currently holds the clipboard. */
  coachPressure: number
  coachName: string
  /** Closed coaching eras + the current era's shield count — the timeline's chapters. */
  coachEras: CoachEra[]
  currentEraShields: number
  /** The grudge callback — a past nemesis returning in this series' Blues sheet. */
  grudgeLine?: string | null
  /** The Fortnight — the between-games news wire, already rendered (empty = quiet fortnight). */
  wireLines?: WireLine[]
  /** The shield streak — current outright run + best, fills the 8-in-a-row strip. */
  streak: ShieldStreak
  /** The dynasty's long-arc line for the completed-series share card. */
  eraLine?: string | null
}

function shieldHeadline(state: SeriesState): string {
  const { seriesScore: s, seriesWinner } = state
  if (!seriesWinner) return 'SERIES COMPLETE'
  if (s.qld === s.nsw) return 'QUEENSLAND RETAIN THE SHIELD'
  return seriesWinner === 'QLD' ? 'QUEENSLAND WIN THE SHIELD' : 'NEW SOUTH WALES WIN THE SHIELD'
}

export function SeriesHubScreen({
  state,
  currentContext,
  wet,
  careerSummary,
  seriesMvp,
  onMenu,
  onPick,
  onSkipDeadRubber,
  onRunOffseason,
  seasonClosed = false,
  dynasty,
  book,
  roster,
  daily,
  onPlayDaily,
  featsLedger,
  scenarioLedger,
  onPlayScenario,
  newFeatNames,
  coachPressure,
  coachName,
  coachEras,
  currentEraShields,
  grudgeLine,
  wireLines = [],
  streak,
  eraLine,
}: SeriesHubScreenProps) {
  const complete = state.status === 'complete'
  const deadRubberPending = !complete && state.seriesWinner != null
  const nextLabel = originLabel(currentContext.gameNumber)
  const opponent = bluesById(state.opponentId)

  const lifting = complete ? state.seriesWinner : null
  useStage(currentContext.venue, wet, lifting ? { mode: 'shield', winner: lifting } : { mode: 'series', held: Math.min(streak.current, THE_RECORD) })

  const upcoming = complete
    ? undefined
    : {
        gameLabel: nextLabel,
        venueName: currentContext.venue.stadium,
        stakesLabel: STAKES_SHORT[currentContext.stakes],
      }

  const facing = (
    <>
      This series, you face <strong>{opponent.name}</strong> — {opponent.blurb}
    </>
  )
  const week: SceneTab = complete
    ? {
        id: 'week',
        label: 'The series',
        body: (
          <>
            {seriesMvp && (
              <div className={`hub-mvp ${seriesMvp.side.toLowerCase()}`}>
                <div className="hub-mvp-label">Player of the Series</div>
                <div className="hub-mvp-name">{seriesMvp.name}</div>
                <div className="hub-mvp-side">{seriesMvp.side === 'QLD' ? 'Queensland' : 'New South Wales'}</div>
              </div>
            )}
            <ShareCard text={buildShareCard(state, seriesMvp, newFeatNames, eraLine)} />
          </>
        ),
      }
    : {
        id: 'week',
        label: 'This week',
        wide: true,
        body: (
          <>
            <div className="hub-facing">
              <p className="hub-opponent">{facing}</p>
              {grudgeLine && <p className="hub-grudge">{grudgeLine}</p>}
            </div>
            <NewsWirePanel lines={wireLines} gameLabel={nextLabel} />
            <ClubFormReport state={state} squad={roster} />
          </>
        ),
      }
  const today: SceneTab = {
    id: 'daily',
    label: 'Daily',
    body: <DailyPanel challenge={daily.challenge} todayRecord={daily.todayRecord} summary={daily.summary} ledger={daily.ledger} onPlay={onPlayDaily} />,
  }
  const chase: SceneTab[] = [
    { id: 'nights', label: 'This Day', wide: true, body: <ScenarioBrowser ledger={scenarioLedger} onPlay={onPlayScenario} /> },
    {
      id: 'feats',
      label: 'Trophies',
      wide: true,
      body: (
        <>
          <TheChase ledger={featsLedger} />
          <FeatCabinet ledger={featsLedger} />
        </>
      ),
    },
  ]
  const records: SceneTab = {
    id: 'records',
    label: 'Records',
    wide: true,
    body: (
      <>
        <DynastyTimeline dynasty={dynasty} eras={coachEras} currentCoachName={coachName} currentEraShields={currentEraShields} />
        <TheEight streak={streak} />
        <HotSeat pressure={coachPressure} coachName={coachName} />
        <HonoursBoard book={book} />
        <CareerLedger summary={careerSummary} />
        <footer className="hub-build-stamp">build {__BUILD_STAMP__}</footer>
      </>
    ),
  }

  return (
    <Scene
      name="hub"
      header={
        <>
          <button type="button" className="hud-btn" onClick={onMenu}>Menu</button>
          <div className="scene-title">
            <h1 className={complete ? (state.seriesWinner === 'NSW' ? 'loss' : 'win') : ''}>{complete ? shieldHeadline(state) : 'THE SERIES'}</h1>
            <p>{dynasty.currentYear} season{complete && ' · Series Complete'}</p>
          </div>
          <SeriesScoreboard state={state} upcoming={upcoming} />
        </>
      }
      caption={complete ? seriesMvp && <p>Player of the Series: <strong>{seriesMvp.name}</strong></p> : <p>{grudgeLine ?? facing}</p>}
      // Once the season is done and today's daily is spent, the next thing worth chasing comes first.
      tabs={hubSpotlight(state.status, daily.todayRecord != null) === 'chase' ? [...chase, week, today, records] : [week, today, ...chase, records]}
      actions={
        complete ? (
          <button type="button" className="btn-primary" onClick={onRunOffseason}>
            {seasonClosed ? `Begin the ${dynasty.currentYear} campaign` : 'End the season · run the off-season'}
          </button>
        ) : deadRubberPending ? (
          <>
            <button type="button" className="btn-ghost" onClick={onSkipDeadRubber}>Skip to the series wrap</button>
            <button type="button" className="btn-primary" onClick={onPick}>Play the dead rubber · {nextLabel}</button>
          </>
        ) : (
          <button type="button" className="btn-primary" onClick={onPick}>Pick your side for {nextLabel}</button>
        )
      }
      flat={<FlatGround shield={lifting} />}
    />
  )
}
