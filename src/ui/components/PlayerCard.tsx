import type { Player } from '../../data/types'
import { playerOverall } from '../../data/rating'
import type { PlayerCondition } from '../../series'
import { formBand, formRatingToDelta, INJURY_CAUSE_LABEL } from '../../series'
import type { ManRecord } from '../../legends'
import { recordLine } from '../../legends'
import './PlayerCard.css'

const INJURY_LABEL: Record<string, string> = { out: 'OUT', doubtful: 'DOUBTFUL', suspended: 'SUSPENDED' }

/** OVR badge tier — a quick visual class read before the number lands. */
function ovrTier(ovr: number): string {
  if (ovr >= 85) return 'ovr-elite'
  if (ovr >= 78) return 'ovr-solid'
  return 'ovr-depth'
}

const ATTR_DEFS: Array<{ key: keyof Player['attrs']; label: string; short: string; color: string }> = [
  { key: 'attack', label: 'Attack', short: 'ATT', color: 'var(--bar-attack)' },
  { key: 'defence', label: 'Defence', short: 'DEF', color: 'var(--bar-defence)' },
  { key: 'speed', label: 'Speed', short: 'SPD', color: 'var(--bar-speed)' },
  { key: 'hands', label: 'Hands', short: 'HND', color: 'var(--bar-hands)' },
  { key: 'composure', label: 'Composure', short: 'CMP', color: 'var(--bar-composure)' },
]

interface PlayerCardProps {
  player: Player
  used?: boolean
  active?: boolean
  /** Highlight as a natural fit for the slot currently being filled. */
  fits?: boolean
  /** Dim as a non-fit while a specialist slot is being filled (still pickable, out of position). */
  faded?: boolean
  /** Live form + injury for this game. When present it drives the form badge + dynamic injury status. */
  condition?: PlayerCondition
  /** What he's done for you so far. */
  record?: ManRecord
  onClick?: () => void
}

export function PlayerCard({ player, used, active, fits, faded, condition, record, onClick }: PlayerCardProps) {
  const injuryKind = condition?.injury.kind ?? 'fit'
  const ruledOut = injuryKind === 'out' || injuryKind === 'suspended'

  const classes = ['player-card']
  if (onClick) classes.push('selectable')
  if (used) classes.push('used')
  if (active) classes.push('active')
  if (fits) classes.push('fits')
  if (faded) classes.push('faded')
  if (ruledOut) classes.push('ruled-out')

  const band = condition ? formBand(condition.form) : null
  const delta = condition ? Math.round(formRatingToDelta(condition.form)) : 0
  const deltaStr = delta > 0 ? `▲${delta}` : delta < 0 ? `▼${Math.abs(delta)}` : ''

  // Ruled-out men are surfaced to assistive tech as a disabled control (rather than a silent dimmed
  // div) so a keyboard/SR user discovers they're unavailable instead of an inert, unannounced card.
  const exposeButton = !!onClick || ruledOut
  const ariaLabel = ruledOut
    ? `${player.name} — ruled out, unavailable`
    : onClick
      ? `Select ${player.name}`
      : undefined

  return (
    <div
      className={classes.join(' ')}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      role={exposeButton ? 'button' : undefined}
      tabIndex={exposeButton ? 0 : undefined}
      aria-disabled={ruledOut || undefined}
      aria-label={ariaLabel}
    >
      <div className="player-card-head">
        <div className={`player-card-ovr ${ovrTier(playerOverall(player))}`} aria-label={`Overall ${Math.round(playerOverall(player))}`}>
          <span className="ovr-num">{Math.round(playerOverall(player))}</span>
          <span className="ovr-label">OVR</span>
        </div>
        <div className="player-card-title">
          <div className="player-card-name">{player.name}</div>
          <div className="player-card-meta">
            {player.club}
            {player.goalKicking >= 40 && ` · Kicks ${player.goalKicking}`}
          </div>
          <div className="player-card-positions">
            {player.naturalPositions.map((p) => (
              <span className="pos-chip" key={p}>
                {p}
              </span>
            ))}
          </div>
        </div>
        <div className="player-card-chips">
          {band && (
            <span className={`player-card-form form-${band}`}>
              {band}
              {deltaStr && <span className="form-delta"> {deltaStr}</span>}
            </span>
          )}
          {condition && injuryKind !== 'fit' && (
            <span
              className={`player-card-injury injury-${injuryKind}`}
              title={condition.injury.cause ? INJURY_CAUSE_LABEL[condition.injury.cause] : undefined}
            >
              {INJURY_LABEL[injuryKind]}
            </span>
          )}
          {!condition && player.status && player.status !== 'available' && (
            <span className={`player-card-status status-${player.status}`}>{player.status}</span>
          )}
          {player.tag && <span className={`player-card-tag tag-${player.tag}`}>{player.tag}</span>}
        </div>
      </div>

      {player.formNote && <div className="player-card-note">{player.formNote}</div>}

      {record && <div className="player-card-record">For you: {recordLine(record)}</div>}

      {/* The five combat ratings, then the engine: stamina decides how long the other five last. */}
      <div className="player-card-attrs">
        {[...ATTR_DEFS.map((d) => ({ ...d, value: player.attrs[d.key] })), { key: 'stamina', label: 'Fitness', short: 'FIT', color: 'var(--good)', value: player.stamina ?? 75 }].map(
          (a) => (
            <div className="attr" key={a.key} title={a.label}>
              <abbr className="attr-label" title={a.label}>
                {a.short}
              </abbr>
              <span className="attr-value">{a.value}</span>
              <span className="attr-track">
                <span className="attr-fill" style={{ width: `${Math.max(4, (a.value - 45) * 1.9)}%`, background: a.color }} />
              </span>
            </div>
          ),
        )}
      </div>

    </div>
  )
}
