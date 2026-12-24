import { useMemo } from 'react'
import { QLD_SQUAD } from '../../data/qldSquad'
import type { SelectedTeam } from '../../engine'
import type { DailyChallenge, DailySummary, Duel, Turn } from '../../daily'
import { duelCard, formatDateKey, loadName } from '../../daily'
import { Forecast } from '../components/Forecast'
import { ShareCard } from '../components/ShareCard'
import { TeamSheet } from '../components/TeamSheet'

interface DailySelectionScreenProps {
  challenge: DailyChallenge
  wet?: boolean
  summary: DailySummary
  /** `straight` skips the build-up. */
  onKickOff: (team: SelectedTeam, straight?: boolean) => void
  /** Leave without playing — browsing the challenge never burns the day's one attempt. */
  onBack: () => void
  /** The Gauntlet and the scenario library reuse this whole picker — same challenge machinery,
   *  a mate-thrown seed or an author-pinned one. */
  mode?: 'daily' | 'gauntlet' | 'scenario'
  /** A scenario's win condition ("Win and hold NSW under 12"). */
  winLine?: string
  /** Who you're up against, and what they did in this match. */
  duel?: Duel
  /** You've already had your go at this one. */
  played?: Turn
}

/**
 * Naming the side for a one-off. Everybody's fit (Coates and Dearden are yours for once) except the men
 * tonight's twist takes away. Kicking off is what spends the attempt; backing out costs nothing.
 */
export function DailySelectionScreen({ challenge, wet = false, summary, onKickOff, onBack, mode = 'daily', winLine, duel, played }: DailySelectionScreenProps) {
  const { twist, opponent, venue } = challenge
  const ruledOutIds = useMemo(() => new Set(twist.ruledOut?.(QLD_SQUAD) ?? []), [twist])
  const missing = QLD_SQUAD.filter((p) => ruledOutIds.has(p.id)).map((p) => p.name)
  const title = mode === 'daily' ? 'The Daily Origin' : mode === 'gauntlet' ? 'Best of three' : 'This Day in Origin'
  const rival = duel?.rival ?? 'Your mate'
  const mark = duel?.theirs && `${rival} finished ${duel.theirs.score.qld}–${duel.theirs.score.nsw}${duel.theirs.reads ? ` and read ${duel.theirs.reads.right} of ${duel.theirs.reads.total}` : ''}. Beat that.`

  return (
    <TeamSheet
      title={title}
      place={`${twist.label} · ${venue.stadium}`}
      venue={venue}
      wet={wet}
      opening={winLine ? `To beat it: ${winLine}` : mark || twist.blurb}
      tonight={mode === 'daily' ? 'Today' : 'The job'}
      brief={
        <div className="sheet-brief">
          <p>
            {mode === 'daily'
              ? `${formatDateKey(challenge.dateKey)}. One match, one attempt.`
              : mode === 'scenario'
                ? 'A pinned match: the same game every time, as often as you like.'
                : duel?.theirs
                  ? 'The same match they played. Finish further in front than they did.'
                  : 'You go first. Then send your mate the same match.'}
          </p>
          {winLine && <p className="big">To beat it: {winLine}</p>}
          {mark && <p className="big">{mark}</p>}
          {duel && duel.legs.you + duel.legs.them > 0 && <p>Legs: you {duel.legs.you}, {duel.rival ?? 'them'} {duel.legs.them}.</p>}
          {played && <p>You’ve had your go: {played.score.qld}–{played.score.nsw}. Play it again if you like, but the first one counts.</p>}
          <div>
            <p className="big">{twist.label}</p>
            <p>{twist.blurb}</p>
          </div>
          <Forecast wet={wet} />
          {missing.length > 0 && <p>Unavailable: <span className="man-hurt">{missing.join(', ')}</span></p>}
          {mode === 'daily' && summary.streak > 0 && <p className="big">Your {summary.streak}-day streak is on the line.</p>}
          {played && duel && <ShareCard label="Your card" text={duelCard(challenge.seed, `at ${venue.groundShort}`, loadName(), played, duel)} />}
        </div>
      }
      squad={QLD_SQUAD}
      opponent={opponent}
      ruledOutIds={ruledOutIds}
      lockLabel={mode === 'gauntlet' ? (duel?.theirs ? 'LOCK IN · ANSWER IT' : 'LOCK IN · SET THE MARK') : mode === 'scenario' ? 'LOCK IN · RUN IT' : 'LOCK IN · PLAY THE DAILY'}
      backLabel="Back"
      onBack={onBack}
      onKickOff={onKickOff}
    />
  )
}
