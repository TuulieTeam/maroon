import { useEffect, useRef } from 'react'
import type { Score, Segment } from '../../engine'
import { Sheet } from './Sheet'

interface HalfTimeSheetProps {
  score: Score
  segments: Segment[]
  button: string
  onBack: () => void
}

/** What the desk made of it, and the way back out. */
export function HalfTimeSheet({ score, segments, button, onBack }: HalfTimeSheetProps) {
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    back.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack()
      // One button in here, so Tab has nowhere else to go.
      if (e.key === 'Tab') {
        e.preventDefault()
        back.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])
  return (
    <Sheet kind="half" label="Half time" modal>
      <h2>Half time</h2>
      <p className="sit">Queensland {score.qld}, New South Wales {score.nsw}.</p>
      <div className="row"><button ref={back} type="button" className="b go" onClick={onBack}>{button}</button></div>
      <ul className="desk">
        {segments.map((s) => (
          <li key={s.persona + s.line}><b>{s.persona}, {s.role.toLowerCase()}</b><p>{s.line}</p></li>
        ))}
      </ul>
    </Sheet>
  )
}
