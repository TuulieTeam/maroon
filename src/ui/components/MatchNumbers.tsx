import type { Channel } from '../../data/types'
import type { MatchResult, PlayerStatLine, Side } from '../../engine'
import { yourEdgeFor, yourEdgePhrase } from '../../engine'
import './LiveStatsPanel.css'
import './MatchNumbers.css'

/**
 * NSW attacks QLD's LEFT defence down NSW's RIGHT channel: NSW tries logged under RIGHT
 * came at the user's left-edge defence. Surface the channel where they leaked most.
 */
function channelCallout(result: MatchResult): string | null {
  const totalNsw = result.stats.tries.NSW
  if (totalNsw === 0) return null
  const byChannel = result.stats.byChannel
  const entries: Array<{ channel: Channel; nsw: number }> = [
    { channel: 'LEFT', nsw: byChannel.LEFT.nswTries },
    { channel: 'MIDDLE', nsw: byChannel.MIDDLE.nswTries },
    { channel: 'RIGHT', nsw: byChannel.RIGHT.nswTries },
  ]
  entries.sort((a, b) => b.nsw - a.nsw)
  const worst = entries[0]
  if (worst.nsw === 0) return null

  // The defensive edge the user owns that NSW attacked (single source of truth in broadcast.ts).
  // Use the same cleaned QLD-POV phrasing as the booth — no "through X, which is your Y-side defence".
  const phrase = yourEdgePhrase(yourEdgeFor(worst.channel))
  return `NSW scored ${worst.nsw} of their ${totalNsw} tries down ${phrase}.`
}

function StatRow({ title, q, n }: { title: string; q: string | number; n: string | number }) {
  return (
    <div className="live-stat-row">
      <span className="ls-q">{q}</span>
      <span className="ls-title">{title}</span>
      <span className="ls-n">{n}</span>
    </div>
  )
}

function completionPct(completed: number, total: number): string {
  if (total <= 0) return '—'
  return `${Math.round((completed / total) * 100)}%`
}

function PlayerTable({ side, lines }: { side: Side; lines: PlayerStatLine[] }) {
  const sorted = [...lines]
    .filter((l) => l.minutesProxy > 0 || l.tackles > 0 || l.runs > 0)
    .sort((a, b) => b.runMetres + b.tries * 100 - (a.runMetres + a.tries * 100))
  const label = side === 'QLD' ? 'Queensland' : 'New South Wales'
  return (
    <div className={`player-table ${side.toLowerCase()}`}>
      <div className="player-table-title">{label}</div>
      <table>
        <caption className="sr-only">{label} player statistics</caption>
        <thead>
          <tr>
            <th className="pn" scope="col">Player</th>
            <th scope="col" title="Runs">R</th>
            <th scope="col" title="Run metres">M</th>
            <th scope="col" title="Tackles">T</th>
            <th scope="col" title="Tackle breaks">TB</th>
            <th scope="col" title="Line breaks">LB</th>
            <th scope="col" title="Tries">Tr</th>
            <th scope="col" title="Errors">Err</th>
            <th scope="col" title="Kicks">K</th>
            <th scope="col" title="Kick metres">Km</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((l) => (
            <tr key={l.id}>
              <td className="pn">{l.name}</td>
              <td>{l.runs}</td>
              <td>{l.runMetres}</td>
              <td>{l.tackles}</td>
              <td>{l.tackleBreaks}</td>
              <td>{l.lineBreaks}</td>
              <td>{l.tries}</td>
              <td>{l.errors}</td>
              <td>{l.kicks}</td>
              <td>{l.kickMetres}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Everything they counted. */
export function MatchNumbers({ result }: { result: MatchResult }) {
  const callout = channelCallout(result)
  const { stats, playerOfMatch: potm } = result
  const lines = (side: Side) => Object.values(stats.players).filter((p) => p.side === side)
  return (
    <>
      <div className={`potm-card ${potm.side.toLowerCase()}`}>
        <div className="potm-label">Player of the Match</div>
        <div className="potm-name">{potm.name}</div>
        <div className="potm-side">{potm.side === 'QLD' ? 'Queensland' : 'New South Wales'}</div>
        <div className="potm-line">
          <strong>{potm.line.runMetres}</strong> m · <strong>{potm.line.tries}</strong>{' '}
          {potm.line.tries === 1 ? 'try' : 'tries'} · <strong>{potm.line.lineBreaks}</strong>{' '}
          {potm.line.lineBreaks === 1 ? 'line break' : 'line breaks'} · <strong>{potm.line.tackles}</strong>{' '}
          {potm.line.tackles === 1 ? 'tackle' : 'tackles'} · <strong>{potm.line.tackleBreaks}</strong>{' '}
          {potm.line.tackleBreaks === 1 ? 'tackle break' : 'tackle breaks'}
        </div>
      </div>

      {callout && (
        <div className="channel-callout">
          <strong>Where the tries came from:</strong> {callout}
        </div>
      )}

      <div className="live-stats-panel result-stats">
        <div className="live-stats-head">
          <span className="ls-team q">QLD</span>
          <h2>The numbers</h2>
          <span className="ls-team n">NSW</span>
        </div>
        <StatRow title="Tries" q={stats.tries.QLD} n={stats.tries.NSW} />
        <StatRow title="Run metres" q={stats.runMetres.QLD} n={stats.runMetres.NSW} />
        <StatRow title="Line breaks" q={stats.lineBreaks.QLD} n={stats.lineBreaks.NSW} />
        <StatRow
          title="Completion"
          q={completionPct(stats.completedSets.QLD, stats.totalSets.QLD)}
          n={completionPct(stats.completedSets.NSW, stats.totalSets.NSW)}
        />
        <StatRow title="Errors" q={stats.errors.QLD} n={stats.errors.NSW} />
        <StatRow title="Penalties conceded" q={stats.penalties.QLD} n={stats.penalties.NSW} />
        <StatRow title="Kicks" q={stats.kicks.QLD} n={stats.kicks.NSW} />
        <StatRow title="Kick metres" q={stats.kickMetres.QLD} n={stats.kickMetres.NSW} />
        <StatRow title="40/20s" q={stats.fortyTwenties.QLD} n={stats.fortyTwenties.NSW} />
        <StatRow title="Forced drop-outs" q={stats.forcedDropOuts.QLD} n={stats.forcedDropOuts.NSW} />
        <StatRow title="Penalty goals" q={stats.penaltyGoals.QLD} n={stats.penaltyGoals.NSW} />
        <StatRow title="Field goals" q={stats.fieldGoals.QLD} n={stats.fieldGoals.NSW} />
      </div>

      <div className="player-tables">
        <PlayerTable side="QLD" lines={lines('QLD')} />
        <PlayerTable side="NSW" lines={lines('NSW')} />
      </div>
      <p className="player-table-legend">
        R runs · M run metres · T tackles · TB tackle breaks · LB line breaks · Tr tries · Err errors · K
        kicks · Km kick metres
      </p>

    </>
  )
}
