import { useRef, useState } from 'react'
import { POSITION_META } from '../../data/positions'
import type { BenchSnapshot, GamePlan } from '../../engine'
import { PlanPicker } from './PlanPicker'
import './CoachBox.css'

interface CoachBoxProps {
  plan: GamePlan
  onPlan: (plan: GamePlan) => void
  bench: BenchSnapshot
  /** A sub that couldn't be made because the moment had passed. */
  lapsed: { off: string; on: string } | null
  onSub: (offId: string, onId: string) => void
  assistantRunsBench: boolean
  onAssistantBench: (auto: boolean) => void
  disabled: boolean
}

function Energy({ value }: { value: number }) {
  const cls = value < 40 ? 'low' : value < 65 ? 'mid' : ''
  return (
    <span className={`energy ${cls}`} role="img" aria-label={`${value}% energy`}>
      <span style={{ width: `${Math.max(4, value)}%` }} />
    </span>
  )
}

export function CoachBox({ plan, onPlan, bench, lapsed, onSub, assistantRunsBench, onAssistantBench, disabled }: CoachBoxProps) {
  const [tab, setTab] = useState<'plan' | 'bench'>('plan')
  const [offId, setOffId] = useState<string | null>(null)
  const off = bench.onField.find((p) => p.id === offId) ?? null
  const prompt = useRef<HTMLParagraphElement>(null)
  const canSub = bench.interchangesLeft > 0 && !disabled

  // The list swaps out under the button just pressed, so take the keyboard to the next instruction.
  const choose = (id: string | null) => {
    setOffId(id)
    prompt.current?.focus({ preventScroll: true })
  }

  return (
    <section className="coach-box" aria-label="The coach's box">
      <div className="coach-tabs" role="group" aria-label="Coach's box view">
        <button type="button" aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
          Game plan
        </button>
        <button type="button" aria-pressed={tab === 'bench'} onClick={() => setTab('bench')}>
          Bench ({bench.interchangesLeft} left)
        </button>
      </div>

      {tab === 'plan' ? (
        <fieldset className="coach-fieldset" disabled={disabled}>
          <PlanPicker plan={plan} onChange={onPlan} cover={bench.bluesCover} />
          <p className="plan-detail">
            {bench.challengeLeft ? 'Captain’s challenge in hand.' : 'Captain’s challenge gone.'}
          </p>
        </fieldset>
      ) : (
        <div className="bench">
          <label className="bench-auto">
            <input type="checkbox" checked={assistantRunsBench} disabled={disabled} onChange={(e) => onAssistantBench(e.target.checked)} />
            Assistant rotates the forwards
          </label>
          {lapsed && (
            <p className="plan-detail bench-lapsed" role="status">
              {lapsed.on} never got on for {lapsed.off}. Things changed out there first.
            </p>
          )}
          <p className="plan-detail" ref={prompt} tabIndex={-1}>
            {!canSub ? 'No interchanges left to make.' : off ? `Who’s on for ${off.name}?` : 'Pick the man coming off.'}
          </p>
          {off && canSub ? (
            <ul className="bench-list">
              {bench.bench.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!p.usable}
                    onClick={() => {
                      onSub(off.id, p.id)
                      choose(null)
                    }}
                  >
                    <span className="bench-name">{p.name}</span>
                    <Energy value={p.energy} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="bench-cancel" onClick={() => choose(null)}>
                  Leave him out there
                </button>
              </li>
            </ul>
          ) : (
            <ul className="bench-list">
              {bench.onField.map((p) => (
                <li key={p.id}>
                  <button type="button" disabled={!canSub} onClick={() => choose(p.id)}>
                    <span className="bench-num">{POSITION_META[p.slot].jersey}</span>
                    <span className="bench-name">{p.name}</span>
                    <Energy value={p.energy} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
