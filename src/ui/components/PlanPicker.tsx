import type { GamePlan } from '../../engine'
import type { Channel } from '../../data/types'
import { DEFENCE, FOCUS, STYLE, coverWord } from '../planWords'
import './PlanPicker.css'

const COVER = { 'loaded up': 'shut', watching: 'warm', open: 'open', even: '' }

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
              <button key={f.id} type="button" className="btn plan-btn" aria-pressed={plan.focus === f.id} onClick={() => onChange({ ...plan, focus: f.id })}>
                {f.label}
                {word && <span className={`plan-cover ${COVER[word]}`}>{word}</span>}
              </button>
            )
          })}
        </div>
      </fieldset>
      <fieldset className="plan-row">
        <legend>With the ball</legend>
        <div className="plan-options">
          {STYLE.map((s) => (
            <button key={s.id} type="button" className="btn plan-btn" aria-pressed={plan.style === s.id} onClick={() => onChange({ ...plan, style: s.id })}>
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
            <button key={d.id} type="button" className="btn plan-btn" aria-pressed={plan.defence === d.id} onClick={() => onChange({ ...plan, defence: d.id })}>
              {d.label}
            </button>
          ))}
        </div>
        <p className="plan-detail">{defence.detail}</p>
      </fieldset>
    </div>
  )
}
