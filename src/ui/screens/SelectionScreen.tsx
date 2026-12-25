import { useMemo } from 'react'
import type { Player, Position } from '../../data/types'
import { QLD_SQUAD } from '../../data/qldSquad'
import { bluesById } from '../../data/bluesVariants'
import type { BluesTeamSheet } from '../../data/bluesVariants'
import type { SelectedTeam, Venue } from '../../engine'
import { conditionFormDelta, DIFFICULTIES, DIFFICULTY_META, INJURY_CAUSE_LABEL } from '../../series'
import type { Difficulty, SeriesState } from '../../series'
import type { Book } from '../../legends'
import { Forecast } from '../components/Forecast'
import { SeriesScoreboard } from '../components/SeriesScoreboard'
import { TeamSheet } from '../components/TeamSheet'
import { knownAs } from '../squad'

interface SelectionScreenProps {
  /** `straight` skips the build-up. */
  onKickOff: (team: SelectedTeam, straight?: boolean) => void
  gameLabel: string
  venue: Venue
  stakesLabel: string
  seriesState: SeriesState
  /** The chosen challenge level (defaults to Origin). Editable only at series start (game 1). */
  difficulty: Difficulty
  onSetDifficulty: (difficulty: Difficulty) => void
  /** The prior game's XVII (player ids), pre-filling the picker when re-picking mid-series. */
  initialLineup?: Partial<Record<Position, string>>
  initialKickerId?: string | null
  /** Today's Daily Origin, if it's still unplayed. */
  onPlayDaily?: () => void
  /** Back to the front gate. */
  onMenu: () => void
  /** The selectable pool — a dynasty year passes its resolved roster; defaults to the base squad. */
  squad?: Player[]
  /** The grudge callback — a past nemesis returning in this series' Blues sheet ("He's back."). */
  grudgeLine?: string | null
  /** The RESOLVED Blues sheet (a dynasty year's aged/replaced side); defaults to the authored one. */
  opponent?: BluesTeamSheet
  /** Rain on the night. */
  wet: boolean
  /** What these men have done for you so far. */
  book: Book
}

/** Naming the side for a game of the series: who's fit, who's hot, and how hard you want it. */
export function SelectionScreen({
  onKickOff, gameLabel, venue, stakesLabel, seriesState, difficulty, onSetDifficulty, initialLineup, initialKickerId, onPlayDaily, onMenu, squad = QLD_SQUAD, grudgeLine, opponent, wet, book,
}: SelectionScreenProps) {
  const conditions = seriesState.playerConditions
  const ruledOutIds = useMemo(
    () => new Set(Object.keys(conditions).filter((id) => conditions[id].injury.kind === 'out' || conditions[id].injury.kind === 'suspended')),
    [conditions],
  )
  // Live form deltas (incl. any play-hurt penalty) so auto-fill picks a form-aware side.
  const formDeltas = useMemo(() => new Map(Object.entries(conditions).map(([id, c]) => [id, conditionFormDelta(c)])), [conditions])
  const news = useMemo(() => squad.flatMap((p) => (conditions[p.id] && conditions[p.id].injury.kind !== 'fit' ? [{ name: p.name, short: knownAs(p), ...conditions[p.id].injury }] : [])), [squad, conditions])
  const last = (men: typeof news) => men.map((m) => m.short).join(', ')
  const missing = news.filter((m) => m.kind !== 'doubtful')
  const doubtful = news.filter((m) => m.kind === 'doubtful')
  const opening = [missing.length && `Out: ${last(missing)}.`, doubtful.length && `In doubt: ${last(doubtful)}.`, 'Tap a jersey.'].filter(Boolean).join(' ')
  // How hard it is gets settled before a ball's kicked.
  const canSetDifficulty = seriesState.games.length === 0

  return (
    <TeamSheet
      title={gameLabel}
      place={venue.stadium}
      stage={stakesLabel}
      venue={venue}
      wet={wet}
      opening={opening}
      tonight="Series"
      setting={canSetDifficulty ? DIFFICULTY_META[difficulty].label : undefined}
      brief={
        <div className="sheet-brief">
          {canSetDifficulty && (
            <div>
              <div className="sheet-hard" role="group" aria-label="Difficulty">
                {DIFFICULTIES.map((d) => (
                  <button key={d} type="button" className="btn" aria-pressed={difficulty === d} onClick={() => onSetDifficulty(d)}>
                    {DIFFICULTY_META[d].label}
                  </button>
                ))}
              </div>
              <p>{DIFFICULTY_META[difficulty].blurb}</p>
            </div>
          )}
          <Forecast wet={wet} />
          <SeriesScoreboard state={seriesState} upcoming={{ gameLabel, venueName: venue.stadium, stakesLabel }} />
          {news.length > 0 && (
            <ul className="man-news" aria-label="Team news">
              {news.map((m) => (
                <li key={m.name}>
                  {m.name} <span className="man-hurt">{m.kind}{m.cause ? `, ${INJURY_CAUSE_LABEL[m.cause]}` : ''}</span>
                </li>
              ))}
            </ul>
          )}
          {onPlayDaily && <button type="button" className="btn" onClick={onPlayDaily}>Play today’s Daily instead</button>}
        </div>
      }
      squad={squad}
      opponent={opponent ?? bluesById(seriesState.opponentId)}
      grudgeLine={grudgeLine}
      conditions={conditions}
      formDeltas={formDeltas}
      ruledOutIds={ruledOutIds}
      book={book}
      initialLineup={initialLineup}
      initialKickerId={initialKickerId}
      lockLabel="Lock in"
      backLabel="Menu"
      onBack={onMenu}
      onKickOff={onKickOff}
    />
  )
}
