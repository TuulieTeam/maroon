import { useEffect } from 'react'
import { COACHING } from '../../engine'
import './KickView.css'

interface RallyButtonProps {
  momentum: number
  /** The minute it went up, once it has. */
  calledAt: number | null
  /** Sent, but play hasn't stopped to hear it yet. */
  sent: boolean
  disabled: boolean
  onRally: () => void
}

/** One word, once a match. */
export function RallyButton({ momentum, calledAt, sent, disabled, onRally }: RallyButtonProps) {
  const wall = momentum <= -COACHING.rally.wallAt / 2
  const off = disabled || sent

  useEffect(() => {
    if (off) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'q' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onRally()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [off, onRally])

  if (calledAt !== null) return null
  const note = sent ? 'Next play.' : wall ? 'Backs to the wall. They’d hear it now.' : 'Once a match. It lifts them, then they pay for it.'
  return (
    <button type="button" className={`rally ${wall ? 'wall' : ''}`} disabled={off} onClick={onRally} title={`${note} (Q)`} aria-label={`QUEENSLANDER! ${note}`}>
      <strong>QUEENSLANDER!</strong>
      {(wall || sent) && <span>{note}</span>}
    </button>
  )
}
