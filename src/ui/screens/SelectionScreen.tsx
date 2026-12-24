import { useEffect, useMemo, useRef, useState } from 'react'
import type { Player, PlayerRole, Position } from '../../data/types'
import { BENCH_POSITIONS, POSITION_META, STARTING_POSITIONS } from '../../data/positions'
import { playerOverall } from '../../data/rating'
import { QLD_SQUAD } from '../../data/qldSquad'
import { bluesById } from '../../data/bluesVariants'
import type { BluesTeamSheet } from '../../data/bluesVariants'
import type { SelectedTeam } from '../../engine'
import { conditionFormDelta, DIFFICULTIES, DIFFICULTY_META, INJURY_CAUSE_LABEL } from '../../series'
import type { Difficulty, SeriesState } from '../../series'
import type { Book } from '../../legends'
import { Forecast } from '../components/Forecast'
import { PlayerCard } from '../components/PlayerCard'
import { FieldLineup } from '../components/FieldLineup'
import { OppositionPanel } from '../components/OppositionPanel'
import { MatchupPanel } from '../components/MatchupPanel'
import { SeriesScoreboard } from '../components/SeriesScoreboard'
import { Wordmark } from '../components/Wordmark'
import { useSquadSelection } from '../hooks/useSquadSelection'
import './SelectionScreen.css'

interface SelectionScreenProps {
  /** `straight` skips the build-up. */
  onKickOff: (team: SelectedTeam, straight?: boolean) => void
  gameLabel: string
  /** Stadium + stakes for the game about to be picked — framed on the scoreboard so selection carries the series tension. */
  venueName: string
  stakesLabel: string
  seriesState: SeriesState
  /** The chosen challenge level (defaults to Origin). Editable only at series start (game 1). */
  difficulty: Difficulty
  onSetDifficulty: (difficulty: Difficulty) => void
  /** The prior game's XVII (player ids), pre-filling the picker when re-picking mid-series. */
  initialLineup?: Partial<Record<Position, string>>
  initialKickerId?: string | null
  /** When today's Daily Origin is still unplayed, the teaser row that jumps to it (a fresh save
   *  starts HERE, not on the hub — without this the Daily would be undiscoverable until game 1). */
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

export function SelectionScreen({
  onKickOff,
  gameLabel,
  venueName,
  stakesLabel,
  seriesState,
  difficulty,
  onSetDifficulty,
  initialLineup,
  initialKickerId,
  onPlayDaily,
  onMenu,
  squad = QLD_SQUAD,
  grudgeLine,
  opponent: opponentProp,
  wet,
  book,
}: SelectionScreenProps) {
  const conditions = seriesState.playerConditions
  // The Blues side drawn for this series — fixed across all three games, revealed in the scouting report.
  const opponent = opponentProp ?? bluesById(seriesState.opponentId)
  // The difficulty dial is a series-start choice — adjustable only until game 1 kicks off.
  const canSetDifficulty = seriesState.games.length === 0
  // Players ruled OUT / SUSPENDED this game — blocked from the XVII.
  const ruledOutIds = useMemo(
    () => new Set(Object.keys(conditions).filter((id) => conditions[id].injury.kind === 'out' || conditions[id].injury.kind === 'suspended')),
    [conditions],
  )
  // Live form deltas (incl. any play-hurt penalty) so auto-fill picks a form-aware side.
  const formDeltas = useMemo(
    () => new Map(Object.entries(conditions).map(([id, c]) => [id, conditionFormDelta(c)])),
    [conditions],
  )
  const selection = useSquadSelection({ initialLineup, initialKickerId, ruledOutIds, formDeltas, squad })
  const [activePosition, setActivePosition] = useState<Position | null>(null)
  // Pool browsing tools — sort by the number that matters, narrow to a role. 'squad' keeps the
  // authored order (spine-first) so the default feel is unchanged.
  const [poolSort, setPoolSort] = useState<'squad' | 'overall' | 'form'>('squad')
  const [roleFilter, setRoleFilter] = useState<'all' | PlayerRole>('all')

  // A starting slot (XIII) has natural-fit specialists; INT/RES slots take anyone, so no fit-sorting.
  const activeIsStarting =
    activePosition != null && !activePosition.startsWith('INT') && !activePosition.startsWith('RES')
  const poolRef = useRef<HTMLDivElement>(null)

  // The browsable pool: role filter first, then the chosen sort, and — when a specialist slot is
  // being filled — its natural fits still float to the top (sorted within each group) so the eye
  // never has to leave the column to find the right man.
  const { orderedPool, fitCount } = useMemo(() => {
    const roleOf = (p: Player) => POSITION_META[p.naturalPositions[0]].role
    const filtered = roleFilter === 'all' ? squad : squad.filter((p) => roleOf(p) === roleFilter)
    const sorted =
      poolSort === 'overall'
        ? [...filtered].sort((a, b) => playerOverall(b) - playerOverall(a))
        : poolSort === 'form'
          ? [...filtered].sort((a, b) => (conditions[b.id]?.form ?? 50) - (conditions[a.id]?.form ?? 50))
          : filtered
    if (!activeIsStarting || !activePosition) return { orderedPool: sorted, fitCount: 0 }
    const fits: Player[] = []
    const rest: Player[] = []
    for (const p of sorted) {
      if (p.naturalPositions.includes(activePosition)) fits.push(p)
      else rest.push(p)
    }
    return { orderedPool: [...fits, ...rest], fitCount: fits.length }
  }, [activeIsStarting, activePosition, squad, roleFilter, poolSort, conditions])

  // The live class read on the sheet as it fills — the aggregate consequence of every pick.
  const teamRating = useMemo(() => {
    const avg = (positions: Position[]): number | null => {
      const men = positions
        .map((pos) => selection.lineup[pos])
        .filter((id): id is string => !!id)
        .map((id) => selection.playerById.get(id))
        .filter((p): p is Player => !!p)
      if (men.length === 0) return null
      return men.reduce((n, p) => n + playerOverall(p), 0) / men.length
    }
    return { starting: avg(STARTING_POSITIONS), bench: avg(BENCH_POSITIONS) }
  }, [selection.lineup, selection.playerById])

  // Bring the pool back into view when a slot opens (it sits above the lineup on a narrow, stacked
  // layout). Instant scroll, so it respects prefers-reduced-motion.
  useEffect(() => {
    if (activeIsStarting) poolRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' })
  }, [activePosition, activeIsStarting])

  // The unavailable QLD men, for the "team news" banner that explains an emptied pre-fill slot.
  const teamNews = useMemo(
    () =>
      squad
        .filter((p) => {
          const k = conditions[p.id]?.injury.kind
          return k === 'out' || k === 'suspended' || k === 'doubtful'
        })
        .map((p) => {
          const injury = conditions[p.id].injury
          return { name: p.name, kind: injury.kind, cause: injury.cause ? INJURY_CAUSE_LABEL[injury.cause] : null }
        }),
    [conditions, squad],
  )

  // Resolve the current selection's assigned slots to Players for the live matchup read.
  // Derived from `selection.lineup`, so it re-computes on every assignment.
  const you = useMemo<Partial<Record<Position, Player>>>(() => {
    const resolved: Partial<Record<Position, Player>> = {}
    for (const [pos, id] of Object.entries(selection.lineup)) {
      if (!id) continue
      const player = selection.playerById.get(id)
      if (player) resolved[pos as Position] = player
    }
    return resolved
  }, [selection.lineup, selection.playerById])

  const handlePoolClick = (playerId: string) => {
    if (activePosition) {
      selection.assign(activePosition, playerId)
      setActivePosition(null)
    }
  }

  const handleSlotClick = (position: Position) => {
    const current = selection.lineup[position]
    if (current) {
      selection.assign(position, null)
      setActivePosition(position)
    } else {
      setActivePosition((prev) => (prev === position ? null : position))
    }
  }

  const handleKickOff = () => {
    const team = selection.buildTeam()
    if (team) onKickOff(team)
  }
  const handleStraight = () => {
    const team = selection.readyTeam()
    if (team) onKickOff(team, true)
  }

  return (
    <div className="app-shell">
      <header className="selection-header">
        <button type="button" className="btn-ghost" onClick={onMenu}>
          Menu
        </button>
        <Wordmark hero sub={`${gameLabel} · Pick Queensland's 19 + 2 reserves, then coach them through it.`} />
      </header>

      {onPlayDaily && (
        <div className="daily-teaser">
          <span>⚡ Today&apos;s Daily Origin is live — one match, one attempt.</span>
          <button className="btn-ghost" onClick={onPlayDaily}>
            Play the Daily
          </button>
        </div>
      )}

      {canSetDifficulty && (
        <div className="difficulty-dial" role="group" aria-label="Difficulty">
          <span className="difficulty-label">Difficulty</span>
          <div className="difficulty-options">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                className={`difficulty-option ${difficulty === d ? 'active' : ''}`}
                aria-pressed={difficulty === d}
                title={DIFFICULTY_META[d].blurb}
                onClick={() => onSetDifficulty(d)}
              >
                {DIFFICULTY_META[d].label}
              </button>
            ))}
          </div>
          <p className="difficulty-blurb">{DIFFICULTY_META[difficulty].blurb}</p>
        </div>
      )}

      <Forecast wet={wet} />

      <div className="selection-layout">
        <section ref={poolRef}>
          <div className="pool-header">
            <h2>Your Squad ({squad.length})</h2>
            <div className="pool-actions">
              <button className="btn-ghost" onClick={selection.autoFill}>
                Auto-fill
              </button>
              <button className="btn-ghost" onClick={selection.clear}>
                Clear
              </button>
            </div>
          </div>
          <div className="pool-toolbar">
            <div className="pool-chipset" role="group" aria-label="Sort the pool">
              {(
                [
                  ['squad', 'Squad'],
                  ['overall', 'Overall'],
                  ['form', 'Form'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pool-chip ${poolSort === key ? 'active' : ''}`}
                  aria-pressed={poolSort === key}
                  onClick={() => setPoolSort(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="pool-chipset" role="group" aria-label="Filter by role">
              {(
                [
                  ['all', 'All'],
                  ['back', 'Backs'],
                  ['half', 'Halves'],
                  ['forward', 'Forwards'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pool-chip ${roleFilter === key ? 'active' : ''}`}
                  aria-pressed={roleFilter === key}
                  onClick={() => setRoleFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="pool-active-hint">
            {activePosition
              ? `Choose a player for #${POSITION_META[activePosition].jersey} ${POSITION_META[activePosition].label}` +
                (activeIsStarting ? ` — ${fitCount} natural ${fitCount === 1 ? 'fit' : 'fits'} up top` : '')
              : 'Tap a lineup slot, then pick a player. Tap the Kicker badge to set your goal kicker.'}
          </div>
          {teamNews.length > 0 && (
            <div className="team-news">
              <span className="team-news-label">Team news</span>
              {teamNews.map((t) => (
                <span key={t.name} className={`team-news-item news-${t.kind}`}>
                  {t.name} <em>{t.kind}{t.cause ? ` · ${t.cause}` : ''}</em>
                </span>
              ))}
            </div>
          )}
          <div className="pool-grid">
            {orderedPool.map((player) => {
              const isRuledOut = ruledOutIds.has(player.id)
              const isUsed = selection.usedIds.has(player.id)
              const isFit = activeIsStarting && activePosition != null && player.naturalPositions.includes(activePosition)
              return (
                <PlayerCard
                  key={player.id}
                  player={player}
                  used={isUsed}
                  fits={isFit}
                  faded={activeIsStarting && !isFit && !isUsed && !isRuledOut}
                  condition={conditions[player.id]}
                  record={book.men[player.id]}
                  onClick={activePosition && !isRuledOut ? () => handlePoolClick(player.id) : undefined}
                />
              )
            })}
          </div>
        </section>

        <aside className="selection-side">
          <SeriesScoreboard
            state={seriesState}
            upcoming={{ gameLabel, venueName, stakesLabel }}
          />
          <FieldLineup
            lineup={selection.lineup}
            playerById={selection.playerById}
            activePosition={activePosition}
            kickerId={selection.kickerId}
            validation={selection.validation}
            teamRating={teamRating}
            onSelectSlot={handleSlotClick}
            onSetKicker={selection.setKickerId}
          />
          <OppositionPanel
            opponentName={opponent.name}
            blurb={opponent.blurb}
            threats={opponent.edgeThreats}
            grudgeLine={grudgeLine}
          />
          <MatchupPanel you={you} opp={opponent.lineup} youForm={formDeltas} threats={opponent.edgeThreats} />
        </aside>
      </div>

      <div className="kickoff-bar">
        <button className="btn-ghost" onClick={handleStraight}>
          Straight to kick-off
        </button>
        {!selection.validation.valid && (
          <button className="btn-primary" onClick={selection.fillGaps}>
            {selection.usedIds.size === 0 ? 'PICK A SIDE FOR ME' : 'FILL THE GAPS'} · {selection.usedIds.size}/21
          </button>
        )}
        {selection.validation.valid && (
          <button className="btn-primary" onClick={handleKickOff}>
            LOCK IN
          </button>
        )}
      </div>
    </div>
  )
}
