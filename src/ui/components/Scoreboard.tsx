import { useEffect, useRef, useState } from 'react'
import type { MatchEvent } from '../../engine'
import './Scoreboard.css'

interface ScoreboardProps {
  current: MatchEvent | null
  tackleCount: number | null
  possession: 'QLD' | 'NSW' | null
  /** -100 (all Blue) … +100 (all Maroon). */
  momentum: number
}

function clockLabel(event: MatchEvent | null): { time: string; half: string } {
  if (!event) return { time: "0'", half: 'Kick Off' }
  if (event.type === 'FULL_TIME') return { time: `${event.minute}'`, half: 'Full Time' }
  if (event.minute > 80 || event.type === 'GOLDEN_POINT') return { time: `${event.minute}'`, half: 'Golden Point' }
  if (event.type === 'HALF_TIME') return { time: "40'", half: 'Half Time' }
  const half = event.minute >= 40 ? '2nd Half' : '1st Half'
  return { time: `${event.minute}'`, half }
}

export function Scoreboard({ current, tackleCount, possession, momentum }: ScoreboardProps) {
  const score = current?.score ?? { qld: 0, nsw: 0 }
  const { qld, nsw } = score
  const { time, half } = clockLabel(current)

  // Flash the score that just changed — the biggest moment in the sport should register on the
  // board the eye is already locked on, not just bump a number silently (the bump is reduced-motion-safe).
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

  return (
    <div className="scoreboard">
      <div className="scoreboard-main">
        <div className="score-team qld">
          <div className="team-name">QLD</div>
          <div className={`team-score ${bumped === 'qld' ? 'scored' : ''}`}>{qld}</div>
        </div>
        <div className="score-clock">
          <div className="clock-time">{time}</div>
          <div className="clock-half">{half}</div>
        </div>
        <div className="score-team nsw">
          <div className="team-name">NSW</div>
          <div className={`team-score ${bumped === 'nsw' ? 'scored' : ''}`}>{nsw}</div>
        </div>
      </div>
      <div
        className="momentum"
        role="img"
        aria-label={`Momentum: ${Math.abs(momentum) < 12 ? 'even' : momentum > 0 ? 'with Queensland' : 'with New South Wales'}`}
      >
        <span className="momentum-qld" style={{ width: `${50 + momentum / 2}%` }} />
      </div>
      <div className="scoreboard-detail">
        {possession && (
          <span>
            <span className={possession === 'QLD' ? 'poss-qld' : 'poss-nsw'}>{possession}</span>
          </span>
        )}
        {tackleCount != null && <span>Tackle {Math.min(6, tackleCount)}</span>}
      </div>
    </div>
  )
}
