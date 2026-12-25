import { useEffect } from 'react'
import { COACHING } from '../../engine'

interface CryButtonProps {
  momentum: number
  /** The minute it went up, once it has. */
  calledAt: number | null
  /** Sent, but play hasn't stopped to hear it yet. */
  sent: boolean
  disabled: boolean
  onCry: () => void
}

const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

/** One word, once a match. */
export function CryButton({ momentum, calledAt, sent, disabled, onCry }: CryButtonProps) {
  const wall = !sent && momentum <= -COACHING.rally.wallAt / 2
  const off = disabled || sent

  useEffect(() => {
    if (off) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'q' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onCry()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [off, onCry])

  const note = calledAt !== null ? `Sung in the ${nth(calledAt)}` : sent ? 'Next play' : wall ? 'Backs to the wall' : ''
  return (
    <button type="button" className={`b cry ${wall && !disabled ? 'wall' : ''}`} disabled={off} onClick={onCry} title="Once a match. It lifts them, then they pay for it. (Q)">
      QUEENSLANDER!
      {note && <small>{note}</small>}
      {!note && <span className="sr-only">Once a match. It lifts them, then they pay for it.</span>}
    </button>
  )
}
