import { useEffect, useRef, useState } from 'react'
import type { MatchEvent } from '../../engine'
import './Scoreboard.css'

interface ScoreboardProps {
  current: MatchEvent
}

/** Only said when the minute doesn't already say it. */
function clockLabel(event: MatchEvent): string | null {
  if (event.type === 'FULL_TIME') return 'Full time'
  if (event.minute > 80 || event.type === 'GOLDEN_POINT') return 'Golden point'
  return event.type === 'HALF_TIME' ? 'Half time' : null
}

/** The bug in the corner of every broadcast: score, clock, who has it, how many tackles, who's on top. */
export function Scoreboard({ current }: ScoreboardProps) {
  const { qld, nsw } = current.score
  const { possession = null, tackle = null, momentum = 0 } = current.live ?? {}
  const label = clockLabel(current)
  const count = tackle === null ? 0 : Math.min(6, tackle)

  // Flash the score that just changed: the biggest moment in the sport should register on the board too.
  const prev = useRef({ qld, nsw })
  const [bumped, setBumped] = useState<'qld' | 'nsw' | null>(null)
  useEffect(() => {
    const side = qld > prev.current.qld ? 'qld' : nsw > prev.current.nsw ? 'nsw' : null
    prev.current = { qld, nsw }
    if (!side) return
    setBumped(side)
    const t = window.setTimeout(() => setBumped(null), 700)
    return () => window.clearTimeout(t)
  }, [qld, nsw])

  const team = (id: 'QLD' | 'NSW', score: number) => (
    <div className={`score-team ${id.toLowerCase()} ${possession === id ? 'has-ball' : ''}`}>
      <span className="team-name">{id}</span>
      <span className={`team-score ${bumped === id.toLowerCase() ? 'scored' : ''}`}>{score}</span>
      {possession === id && <span className="sr-only">in possession</span>}
    </div>
  )

  return (
    <div className="scoreboard" role="group" aria-label="Scoreboard">
      <div className="scoreboard-main">
        {team('QLD', qld)}
        <div className="score-clock">
          <span className="clock-time">{current.type === 'HALF_TIME' ? 40 : current.minute}&apos;</span>
          {label && <span className="clock-half">{label}</span>}
        </div>
        {team('NSW', nsw)}
      </div>
      <div
        className="momentum"
        role="img"
        aria-label={`Momentum: ${Math.abs(momentum) < 12 ? 'even' : momentum > 0 ? 'with Queensland' : 'with New South Wales'}`}
      >
        <span className="momentum-qld" style={{ width: `${50 + momentum / 2}%` }} />
      </div>
      <div className={`tackles ${possession === 'NSW' ? 'nsw' : 'qld'}`} role="img" aria-label={count ? `Tackle ${count}` : 'New set'}>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n} className={n <= count ? (n >= 5 ? 'on last' : 'on') : ''} />
        ))}
      </div>
    </div>
  )
}
