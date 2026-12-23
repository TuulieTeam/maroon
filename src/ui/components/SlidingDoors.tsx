import { useEffect, useState } from 'react'
import type { CoachLog, Fixture } from '../../match/fixture'
import { judgeCall, ODDS_RUNS, slidingDoors } from '../../match/slidingDoors'
import type { CallOdds, OddsRequest, SlidingDoor } from '../../match/slidingDoors'
import './SlidingDoors.css'

function outcome(d: SlidingDoor): string {
  const { qld, nsw } = d.otherScore
  if (d.otherWinner === 'QLD') return `Queensland win ${qld}–${nsw}`
  if (d.otherWinner === 'NSW') return `the Blues win ${nsw}–${qld}`
  return `it finishes ${qld}–${nsw}`
}

const VERDICT = {
  good: 'Good call.',
  bad: 'The other call was the better bet.',
  even: 'Too close to call on the scoreboard.',
}

/** The calls that mattered, the match you'd have had without them, and whether they were any good. */
export function SlidingDoors({ fixture, log }: { fixture: Fixture; log: CoachLog }) {
  const [doors, setDoors] = useState<SlidingDoor[] | null>(null)
  const [reads, setReads] = useState({ right: 0, total: 0 })
  const [odds, setOdds] = useState<Record<number, CallOdds>>({})
  const made = log.calls.some((c) => c.type === 'DECIDE')

  useEffect(() => {
    if (!made) return
    let stale = false
    let worker: Worker | null = null
    void slidingDoors(fixture, log).then(({ doors: found, reads: tally }) => {
      if (stale) return
      setDoors(found)
      setReads(tally)
      if (found.length === 0) return
      worker = new Worker(new URL('../../match/odds.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<CallOdds>) => setOdds((prev) => ({ ...prev, [e.data.seq]: e.data }))
      for (const d of found) {
        const job: OddsRequest = { fixture, calls: log.calls, seq: d.seq, yours: d.yourChoice, other: d.otherChoice, runs: ODDS_RUNS }
        worker.postMessage(job)
      }
    })
    return () => {
      stale = true
      worker?.terminate()
    }
  }, [fixture, log, made])

  if (!made) return null
  return (
    <section className="doors" aria-labelledby="doors-title">
      <h2 id="doors-title">Sliding doors</h2>
      {reads.total > 0 && (
        <p className="doors-tally">
          You read {reads.right} of {reads.total} moments right.
        </p>
      )}
      <p className="doors-intro">
        Your match, replayed once with one call changed. Then the same moment played out {ODDS_RUNS} times each way, to
        see if the call was any good.
      </p>
      {doors === null ? (
        <p className="doors-intro">Replaying your big calls…</p>
      ) : doors.length === 0 ? (
        <p className="doors-intro">None of your calls would have moved the final margin. The players owned this one.</p>
      ) : (
        <ul>
          {doors.map((d) => {
            const o = odds[d.seq]
            const verdict = o ? judgeCall(o) : null
            return (
              <li key={d.seq} className={verdict ?? undefined}>
                <span className="doors-minute">{d.minute}′</span>
                <div>
                  <p className="doors-call">
                    You called <strong>{d.yourCall.toLowerCase()}</strong>. With <strong>{d.otherCall.toLowerCase()}</strong>, {outcome(d)}.
                  </p>
                  {d.read && (
                    <p className="doors-read">
                      {d.read.clue} {d.read.verdict}
                    </p>
                  )}
                  {o && verdict ? (
                    <p className="doors-worth">
                      {VERDICT[verdict]} From there you win {o.yourWins} in {o.runs} your way, {o.otherWins} the other.
                    </p>
                  ) : (
                    <p className="doors-worth">Working out the odds…</p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
