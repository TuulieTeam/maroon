import { useEffect, useRef } from 'react'
import type { Decision } from '../../engine'
import './CoachBox.css'

/** The match has stopped and everyone is looking at the box. Number keys work too. */
export function DecisionCard({ decision, onChoose }: { decision: Decision; onChoose: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [])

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
    <div className="decision" ref={ref} tabIndex={-1} role="group" aria-label={[decision.title, decision.situation, decision.read].filter(Boolean).join(' ')}>
      <h2 className="decision-title">{decision.title}</h2>
      <p className="decision-situation">{decision.situation}</p>
      {decision.read && <p className="decision-read">{decision.read}</p>}
      <div className="decision-options">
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
