import type { AttackFocus, AttackStyle, DefenceStyle, GamePlan } from '../../engine'
import type { Channel } from '../../data/types'
import './CoachBox.css'

const FOCUS: Array<{ id: AttackFocus; label: string }> = [
  { id: 'BALANCED', label: 'Spread it' },
  { id: 'LEFT', label: 'Left edge' },
  { id: 'MIDDLE', label: 'Middle' },
  { id: 'RIGHT', label: 'Right edge' },
]
const STYLE: Array<{ id: AttackStyle; label: string; detail: string }> = [
  { id: 'CONTROL', label: 'Safe hands', detail: 'Fewer errors, fewer breaks. Good against a slide, poor against a rush.' },
  { id: 'BALANCED', label: 'Even', detail: 'Play what’s in front of you.' },
  { id: 'EXPANSIVE', label: 'Throw it', detail: 'More breaks, more dropped ball. Good against a rush, poor against a slide.' },
]
const DEFENCE: Array<{ id: DefenceStyle; label: string; detail: string }> = [
  { id: 'HOLD', label: 'Hold', detail: 'Keep the line and trust each other.' },
  { id: 'RUSH', label: 'Rush up', detail: 'Force errors and cut metres. Risky if they start throwing it.' },
  { id: 'SLIDE', label: 'Slide', detail: 'Hard to break. You’ll give up metres, and safe footy rolls you.' },
]

/** What the Blues are doing about your attack, in words a coach would use. */
function coverWord(points: number): { text: string; cls: string } {
  if (points >= 3) return { text: 'loaded up', cls: 'shut' }
  if (points >= 1.2) return { text: 'watching', cls: 'warm' }
  if (points <= -1) return { text: 'open', cls: 'open' }
  return { text: 'even', cls: '' }
}

interface PlanPickerProps {
  plan: GamePlan
  onChange: (plan: GamePlan) => void
  /** Live only: how hard the Blues are covering each of your channels right now. */
  cover?: Record<Channel, number>
}

export function PlanPicker({ plan, onChange, cover }: PlanPickerProps) {
  const style = STYLE.find((s) => s.id === plan.style)!
  const defence = DEFENCE.find((d) => d.id === plan.defence)!
  return (
    <div className="plan">
      <fieldset className="plan-row">
        <legend>Attack</legend>
        <div className="plan-options four">
          {FOCUS.map((f) => {
            const word = cover && f.id !== 'BALANCED' ? coverWord(cover[f.id]) : null
            return (
              <button key={f.id} type="button" className="plan-btn" aria-pressed={plan.focus === f.id} onClick={() => onChange({ ...plan, focus: f.id })}>
                {f.label}
                {word && <span className={`plan-cover ${word.cls}`}>{word.text}</span>}
              </button>
            )
          })}
        </div>
      </fieldset>
      <fieldset className="plan-row">
        <legend>With the ball</legend>
        <div className="plan-options">
          {STYLE.map((s) => (
            <button key={s.id} type="button" className="plan-btn" aria-pressed={plan.style === s.id} onClick={() => onChange({ ...plan, style: s.id })}>
              {s.label}
            </button>
          ))}
        </div>
        <p className="plan-detail">{style.detail}</p>
      </fieldset>
      <fieldset className="plan-row">
        <legend>Without it</legend>
        <div className="plan-options">
          {DEFENCE.map((d) => (
            <button key={d.id} type="button" className="plan-btn" aria-pressed={plan.defence === d.id} onClick={() => onChange({ ...plan, defence: d.id })}>
              {d.label}
            </button>
          ))}
        </div>
        <p className="plan-detail">{defence.detail}</p>
      </fieldset>
    </div>
  )
}
