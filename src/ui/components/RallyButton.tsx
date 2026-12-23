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

  return (
    <button type="button" className={`rally ${wall ? 'wall' : ''}`} disabled={off} onClick={onRally}>
      <strong>QUEENSLANDER!</strong>
      <span>
        {calledAt !== null
          ? `Called in the ${ordinal(calledAt)} minute.`
          : sent
            ? 'Next play.'
            : wall
              ? 'Backs to the wall. They’d hear it now.'
              : 'Once a match. It lifts them, then they pay for it.'}
      </span>
    </button>
  )
}

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
}
