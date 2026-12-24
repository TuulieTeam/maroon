import type { ReactNode } from 'react'
import { POSITION_META } from '../../data/positions'
import type { MatchResult } from '../../engine'
import type { FeatMint, NearMiss } from '../../feats'
import type { CoachLog, Fixture } from '../../match/fixture'
import { numbersOf } from '../ground/play'
import { useStage } from '../ground/useGround'
import { useReplay } from '../hooks/useReplay'
import { surname } from '../squad'
import { BroadcastPanel } from './BroadcastPanel'
import { FeatToast } from './FeatToast'
import { FlatGround } from './FlatGround'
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

/** Full time, out on the grass. Every kind of match ends here. */
export function ResultScene({ result, fixture, log, mood, verdict, flavour, standing, featMints = [], nearMisses = [], tabs = [], start, papers, actions }: ResultSceneProps) {
  const { finalScore, iconicMoment, playerOfMatch: best, winner, stats } = result
  const { venue } = fixture.setup.series ?? {}
  const wet = fixture.setup.wet === true
  const replay = useReplay(result, fixture)
  const jersey = numbersOf(best.side === 'QLD' ? fixture.setup.qld : fixture.setup.nsw).get(best.id) ?? POSITION_META.LK.jersey
  useStage(
    venue,
    wet,
    replay.event
      ? { mode: 'match', again: true }
      : { mode: 'after', winner: winner === 'DRAW' ? null : winner, star: { side: best.side, jersey, text: `${surname(best.name)}, player of the match` } },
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
      name={`result ${mood}`}
      header={
        <>
          <h1 className="result-verdict">{verdict}</h1>
          <div className="result-score" role="group" aria-label={`Queensland ${finalScore.qld}, New South Wales ${finalScore.nsw}`}>
            <span className="qld">QLD <b>{finalScore.qld}</b></span>
            <span className="nsw"><b>{finalScore.nsw}</b> NSW</span>
          </div>
          {droppies > 0 && <p className="result-note">incl. {kicked.join(' + ')} field goal{droppies > 1 && 's'}</p>}
          <p className="result-flavour">{flavour}</p>
          {standing}
        </>
      }
      caption={
        iconicMoment && (
          <p className={`result-moment ${iconicMoment.side.toLowerCase()}`}>
            <b>⭐ The Moment · {iconicMoment.minute}′</b> {iconicMoment.line}
          </p>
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
      flat={<FlatGround />}
      playing={replay.event ? <ReplayView replay={replay} venue={venue} wet={wet} /> : undefined}
    >
      {earned.length > 0 && (
        <p className="result-feat" role="status">
          🏅 {firsts.length > 0 ? 'FEAT' : 'AGAIN'} · {earned[0].def.name}
          {featMints.length > 1 && <small> and {featMints.length - 1} more</small>}
        </p>
      )}
    </Scene>
  )
}
