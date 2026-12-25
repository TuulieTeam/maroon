import { useContext, useRef } from 'react'
import type { ReactNode } from 'react'
import { POSITION_META } from '../../data/positions'
import type { MatchResult } from '../../engine'
import type { FeatMint, NearMiss } from '../../feats'
import type { CoachLog, Fixture } from '../../match/fixture'
import { numbersOf } from '../ground/play'
import { useReplay } from '../hooks/useReplay'
import { BackdropContext, useBackdrop } from '../paper/backdropContext'
import { surname } from '../squad'
import { BroadcastPanel } from './BroadcastPanel'
import { FeatToast } from './FeatToast'
import { Highlights, ReplayView } from './Highlights'
import { MatchNumbers } from './MatchNumbers'
import { NearMissLines } from './NearMissLines'
import { Scene } from './Scene'
import type { SceneTab } from './Scene'
import { SlidingDoors } from './SlidingDoors'
import './ResultScene.css'

/** The match you've just coached, and how you coached it. */
export interface PlayedMatch {
  result: MatchResult
  fixture: Fixture
  log: CoachLog
}

interface ResultSceneProps extends PlayedMatch {
  /** Which way it feels, which isn't always who won. */
  mood: 'win' | 'loss' | 'draw'
  verdict: string
  flavour: string
  /** Under the score: the series, the streak, what you were set. */
  standing?: ReactNode
  featMints?: FeatMint[]
  nearMisses?: NearMiss[]
  /** Only this kind of match has these. They come first. */
  tabs?: SceneTab[]
  start?: string
  /** Read all about it: what the papers and the press had to say, under the desk. */
  papers?: ReactNode
  actions: ReactNode
}

/** Full time. Every kind of match ends here. */
export function ResultScene({ result, fixture, log, mood, verdict, flavour, standing, featMints = [], nearMisses = [], tabs = [], start, papers, actions }: ResultSceneProps) {
  const { finalScore, iconicMoment, playerOfMatch: best, winner, stats } = result
  const { venue } = fixture.setup.series ?? {}
  const wet = fixture.setup.wet === true
  const replay = useReplay(result, fixture)
  const jersey = numbersOf(best.side === 'QLD' ? fixture.setup.qld : fixture.setup.nsw).get(best.id) ?? POSITION_META.LK.jersey
  const view = useRef<HTMLDivElement>(null)
  const drawn = useContext(BackdropContext) !== null
  useBackdrop(
    venue,
    wet,
    replay.event
      ? null
      : {
          mode: 'after',
          winner: winner === 'DRAW' ? null : winner,
          score: { QLD: finalScore.qld, NSW: finalScore.nsw },
          star: { side: best.side, jersey, text: `${surname(best.name)}, player of the match` },
        },
    view,
  )

  // A nod to a one-pointer in the result, if either side landed one.
  const kicked = (['QLD', 'NSW'] as const).filter((s) => stats.fieldGoals[s] > 0).map((s) => `${stats.fieldGoals[s]} ${s}`)
  const droppies = stats.fieldGoals.QLD + stats.fieldGoals.NSW
  const firsts = featMints.filter((m) => m.isFirst)
  const earned = firsts.length > 0 ? firsts : featMints

  const story: SceneTab = {
    id: 'story',
    label: 'The wrap',
    wide: true,
    body: (
      <>
        <BroadcastPanel slot="postGame" segments={result.broadcast.postGame} />
        {papers}
      </>
    ),
  }
  return (
    <Scene
      name={`result ${mood} ${winner === 'QLD' ? 'ours' : ''}`}
      view={view}
      header={
        <>
          <div className="result-words">
            <h1>{verdict}</h1>
            {/* It's cut four foot high in the picture too, but there are men standing in front of that. */}
            <p className={`result-score ${drawn ? '' : 'big'}`}>Queensland {finalScore.qld}, Blues {finalScore.nsw}</p>
            <p className="result-flavour">
              {flavour}
              {droppies > 0 && ` That’s with ${kicked.join(' and ')} field goal${droppies > 1 ? 's' : ''}.`}
            </p>
          </div>
          {standing}
        </>
      }
      caption={
        (iconicMoment || earned.length > 0) && (
          <>
            {earned.length > 0 && (
              <p className="result-feat" role="status">
                {firsts.length > 0 ? 'A feat' : 'Again'}: {earned[0].def.name}
                {featMints.length > 1 && `, and ${featMints.length - 1} more`}
              </p>
            )}
            {iconicMoment && (
              <p className={`result-moment ${iconicMoment.side.toLowerCase()}`}>
                <b>The moment, {iconicMoment.minute}′.</b> {iconicMoment.line}
              </p>
            )}
          </>
        )
      }
      tabs={[
        ...tabs,
        ...(replay.clips.length > 0 ? [{ id: 'tries', label: 'Highlights', body: <Highlights replay={replay} /> }] : []),
        ...(log.calls.some((c) => c.type === 'DECIDE') ? [{ id: 'calls', label: 'Your calls', body: <SlidingDoors fixture={fixture} log={log} /> }] : []),
        story,
        { id: 'numbers', label: 'Numbers', wide: true, body: <MatchNumbers result={result} /> },
        ...(featMints.length + nearMisses.length > 0
          ? [{
              id: 'feats',
              label: 'Feats',
              body: (
                <>
                  <FeatToast mints={featMints} />
                  <NearMissLines misses={nearMisses} />
                </>
              ),
            }]
          : []),
      ]}
      start={start}
      actions={actions}
      playing={replay.event ? <ReplayView replay={replay} fixture={fixture} /> : undefined}
    />
  )
}
