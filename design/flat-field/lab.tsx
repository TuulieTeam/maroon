// The real match screen on any match you like: ?seed=7&venue=ACCOR&wet=1&game=3&us=1&them=1&one=1
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/styles/global.css'
import { DEFAULT_PLAN } from '../../src/engine'
import type { CoachCall, MatchSetup, SelectedTeam } from '../../src/engine'
import type { Player, Position } from '../../src/data/types'
import { QLD_SQUAD } from '../../src/data/qldSquad'
import { bluesById } from '../../src/data/bluesVariants'
import { buildAutoLineup } from '../../src/data/autoSelect'
import { MATCHDAY_POSITIONS, POSITION_ORDER } from '../../src/data/positions'
import { VENUES } from '../../src/series/venues'
import { playFixture } from '../../src/match/fixture'
import { GroundProvider } from '../../src/ui/ground/Ground'
import { LiveMatchScreen } from '../../src/ui/screens/LiveMatchScreen'

const q = new URLSearchParams(location.search)
const n = (k: string, d: number) => Number(q.get(k) ?? d)
const venue = VENUES[(q.get('venue') ?? 'SUNCORP') as keyof typeof VENUES]
const byId = new Map(QLD_SQUAD.map((p) => [p.id, p]))
const auto = buildAutoLineup(QLD_SQUAD)
const lineup = Object.fromEntries(POSITION_ORDER.map((p) => [p, byId.get(auto[p]!)!])) as Record<Position, Player>
const kicker = MATCHDAY_POSITIONS.slice(0, 13).map((p) => lineup[p]).sort((a, b) => (b.goalKicking ?? 0) - (a.goalKicking ?? 0))[0]
const blues = bluesById(undefined)
const qld: SelectedTeam = { side: 'QLD', lineup, kickerId: kicker.id }
const nsw: SelectedTeam = { side: 'NSW', lineup: blues.lineup, kickerId: blues.kickerId, edgeThreats: blues.edgeThreats, defence: blues.defence }
const setup = { qld, nsw, wet: q.has('wet'), series: { gameNumber: n('game', 3), seriesScore: { qld: n('us', 1), nsw: n('them', 1) }, venue, stakes: 'G3_DECIDER', ...(q.has('one') ? { oneOff: true } : {}) } } as MatchSetup
const play = (seed: number) => playFixture({ setup, seed, plan: DEFAULT_PLAN }, [])
const w = window as unknown as Record<string, unknown>
/** Seeds with something worth looking at in them. */
w.find = (from = 1, to = 60) => {
  const out: Record<string, number[]> = {}
  const add = (k: string, s: number) => ((out[k] ??= []).includes(s) ? 0 : out[k].push(s))
  for (let s = from; s <= to; s++) {
    const r = play(s)
    for (const e of r.events) { add(e.type, s); if (e.decision) add(`${e.decision.kind}${e.decision.options.length}`, s) }
    const m = r.finalScore.qld - r.finalScore.nsw
    add(m > 0 ? 'WIN' : m < 0 ? 'LOSS' : 'DRAW', s)
    if (m < -18) add('THRASHED', s)
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.slice(0, 5)]))
}
/** Always press button `pick`: how many calls until one has five answers, for the quickest match to get there. */
w.route = (pick: number, to = 25) => {
  let best = { seed: 0, calls: 99 }
  for (let seed = 1; seed <= to; seed++) {
    const calls: CoachCall[] = []
    for (let k = 0; k < Math.min(best.calls, 14); k++) {
      const ask = playFixture({ setup, seed, plan: DEFAULT_PLAN }, calls).events.find((e) => e.decision && e.decision.kind !== 'STRIKE' && !calls.some((c) => c.atSeq === e.seq))
      if (!ask) break
      const { options } = ask.decision!
      if (options.length === 5) { best = { seed, calls: k }; break }
      calls.push({ type: 'DECIDE', atSeq: ask.seq, choice: options[Math.min(pick, options.length - 1)].id })
    }
  }
  return best
}
w.finished = null
export function Lab() {
  const [over, setOver] = useState(false)
  return over ? <p id="over">Over</p> : <LiveMatchScreen fixture={{ setup, seed: n('seed', 7), plan: DEFAULT_PLAN }} gameLabel={q.get('label') ?? 'Game 3'} venueName={venue.stadium} stakesLabel={q.get('stakes') ?? 'The decider'} onComplete={(r) => { w.finished = r.finalScore; setOver(true) }} />
}
createRoot(document.getElementById('root')!).render(<StrictMode><GroundProvider><Lab /></GroundProvider></StrictMode>)
