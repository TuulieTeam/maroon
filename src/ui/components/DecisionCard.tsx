import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decision } from '../../engine'
import { tipFor, tipHeard } from '../tips'
import './CoachBox.css'

/** The match has stopped and everyone is looking at the box. Number keys work too. */
export function DecisionCard({ decision, onChoose: choose }: { decision: Decision; onChoose: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tip] = useState(() => tipFor(decision.kind))
  const onChoose = useCallback(
    (id: string) => {
      tipHeard(decision.kind)
      choose(id)
    },
    [choose, decision.kind],
  )

  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    // With a man in the clear, half the clue is on the pitch. LiveMatchScreen frames the two together.
    if (!decision.away) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [decision.away])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held key must not answer the next question too.
      if (e.repeat) return
      const option = decision.options[Number(e.key) - 1]
      if (option && !e.ctrlKey && !e.metaKey && !e.altKey) onChoose(option.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [decision, onChoose])

  return (
    <div className="decision" ref={ref} tabIndex={-1} role="group" aria-label={[decision.title, decision.situation, decision.read, tip].filter(Boolean).join(' ')}>
      <h2 className="decision-title">{decision.title}</h2>
      <p className="decision-situation">{decision.situation}</p>
      {decision.read && <p className="decision-read">{decision.read}</p>}
      {tip && <p className="decision-tip">{tip}</p>}
      <div className={`decision-options ${decision.kind === 'AWAY' ? 'three' : ''}`}>
        {decision.options.map((o, i) => (
          <button key={o.id} type="button" className="decision-option" onClick={() => onChoose(o.id)}>
            <span className="decision-label">
              <span className="decision-key" aria-hidden="true">{i + 1}</span>
              {o.label}
              {o.odds !== undefined && <span className="decision-odds">{o.odds}%</span>}
            </span>
            <span className="decision-detail">{o.detail}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
