import { useMemo, useState } from 'react'
import type { Player, PlayerRole, Position } from '../../data/types'
import { POSITION_META, POSITION_ORDER, STARTING_POSITIONS } from '../../data/positions'
import { playerOverall } from '../../data/rating'
import type { Book } from '../../legends'
import type { PlayerCondition } from '../../series'
import { formBand, formRatingToDelta, INJURY_CAUSE_LABEL } from '../../series'
import type { Lineup } from '../hooks/useSquadSelection'
import { Pic } from '../paper/Pic'
import { ATTR_DEFS, spotName } from '../squad'
import { PlayerCard } from './PlayerCard'
import './ManList.css'

export type Conditions = Record<string, PlayerCondition>

const SORTS = [['best', 'Best'], ['form', 'Form'], ['squad', 'Squad']] as const
const ROLES: Array<[PlayerRole | 'all', string]> = [['all', 'All'], ['back', 'Backs'], ['half', 'Halves'], ['forward', 'Forwards']]
const FIT = { label: 'Fitness', color: 'var(--good)' }

interface ManListProps {
  squad: Player[]
  lineup: Lineup
  /** The jersey going begging. Without one, this is just the squad to look over. */
  position?: Position
  conditions?: Conditions
  ruledOutIds: ReadonlySet<string>
  book?: Book
  kickerId: string | null
  /** Rank them by their boot, and only the men who'll be out there. */
  kicking?: boolean
  onPick?: (playerId: string) => void
}

/** The squad, best men for the job first. One tap picks him; the button beside him tells you more. */
export function ManList({ squad, lineup, position, conditions, ruledOutIds, book, kickerId, kicking = false, onPick }: ManListProps) {
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('best')
  const [role, setRole] = useState<PlayerRole | 'all'>('all')
  const [about, setAbout] = useState<string | null>(null)
  const specialist = position !== undefined && STARTING_POSITIONS.includes(position)
  const spotOf = useMemo(() => new Map(POSITION_ORDER.flatMap((p) => (lineup[p] ? [[lineup[p], p] as const] : []))), [lineup])

  const groups = useMemo(() => {
    const form = (p: Player) => conditions?.[p.id]?.form ?? 50
    const men = squad.filter((p) => (kicking ? spotOf.has(p.id) && !spotOf.get(p.id)!.startsWith('RES') : specialist || role === 'all' || POSITION_META[p.naturalPositions[0]].role === role))
    if (kicking) men.sort((a, b) => b.goalKicking - a.goalKicking)
    else if (sort === 'best') men.sort((a, b) => playerOverall(b) - playerOverall(a))
    else if (sort === 'form') men.sort((a, b) => form(b) - form(a))
    if (kicking || !position) return [{ title: '', men }]
    const free = men.filter((p) => !spotOf.has(p.id) && !ruledOutIds.has(p.id))
    const fits = (p: Player) => !specialist || p.naturalPositions.includes(position)
    return [
      { title: '', men: free.filter(fits) },
      { title: 'Out of position', men: free.filter((p) => !fits(p)) },
      { title: 'Already picked', men: men.filter((p) => spotOf.has(p.id) && spotOf.get(p.id) !== position) },
      { title: 'Unavailable', men: men.filter((p) => ruledOutIds.has(p.id)) },
    ].filter((g) => g.men.length > 0)
  }, [squad, kicking, specialist, role, sort, position, conditions, spotOf, ruledOutIds])

  return (
    <div className="man-list">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title || 'Players'}>
          {g.title && <h3>{g.title}</h3>}
          <ul>
            {g.men.map((p) => {
              const c = conditions?.[p.id]
              const out = ruledOutIds.has(p.id)
              const delta = c ? Math.round(formRatingToDelta(c.form)) : 0
              const spot = spotOf.get(p.id)
              const hurt = c && c.injury.kind !== 'fit' ? `${c.injury.kind}${c.injury.cause ? `, ${INJURY_CAUSE_LABEL[c.injury.cause]}` : ''}` : out ? 'out' : ''
              const open = about === p.id
              const inner = (
                <>
                  <b className="man-ovr">{Math.round(playerOverall(p))}</b>
                  <span className="man-name">
                    <strong>{p.name}</strong>
                    <small>
                      {hurt && <span className="man-hurt">{hurt}</span>}
                      {c && delta !== 0 && <span className={delta > 0 ? 'man-up' : 'man-down'}>{formBand(c.form)} {delta > 0 ? '▲' : '▼'}{Math.abs(delta)}</span>}
                      {spot && spot !== position && <span>{spotName(spot)}</span>}
                      {!spot && (!specialist || !p.naturalPositions.includes(position)) && <span>{spotName(p.naturalPositions[0])}</span>}
                      {(kicking || p.goalKicking >= 40) && <span>Kicks {p.goalKicking}</span>}
                      {p.id === kickerId && <span className="man-up">Goal kicker</span>}
                    </small>
                  </span>
                  {/* The card has these with names and numbers on. Here it's the shape of him that counts. */}
                  <span className="man-bars" aria-hidden="true">
                    {[...ATTR_DEFS.map((d) => ({ ...d, value: p.attrs[d.key] })), { ...FIT, value: p.stamina ?? 75 }].map((a) => (
                      <i key={a.label} title={`${a.label} ${a.value}`} style={{ height: `${Math.max(6, Math.min(100, (a.value - 45) * 1.9))}%`, background: a.color }} />
                    ))}
                  </span>
                </>
              )
              return (
                <li key={p.id} className={out ? 'is-out' : ''}>
                  <div className="man-row">
                    {onPick ? (
                      <button type="button" className="man-pick" aria-disabled={out || undefined} onClick={out ? undefined : () => onPick(p.id)}>
                        {inner}
                      </button>
                    ) : (
                      <div className="man-pick">{inner}</div>
                    )}
                    <button type="button" className="man-more" aria-expanded={open} aria-label={`About ${p.name}`} onClick={() => setAbout(open ? null : p.id)}>
                      <Pic name={open ? 'close' : 'more'} />
                    </button>
                  </div>
                  {open && <PlayerCard player={p} condition={c} record={book?.men[p.id]} />}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {!kicking && (
        <div className="man-tools">
          <div role="group" aria-label="Sort players">
            {SORTS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}>{label}</button>
            ))}
          </div>
          {!specialist && (
            <div role="group" aria-label="Show">
              {ROLES.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={role === key} onClick={() => setRole(key)}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
