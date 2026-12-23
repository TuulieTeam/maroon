import type { WireLine } from '../../series'
import './NewsWirePanel.css'

/**
 * THE FORTNIGHT — the between-games news wire on the series hub. Everything the club round did in
 * silence, told as stories: who's ruled out and why, who fronted the judiciary, who's tearing club
 * footy apart, and what's leaking out of the Blues camp. Renders nothing on a quiet fortnight.
 */
export function NewsWirePanel({ lines, gameLabel }: { lines: WireLine[]; gameLabel: string }) {
  if (lines.length === 0) return null
  return (
    <section className="news-wire" aria-label="The fortnight's news">
      <div className="news-wire-masthead">
        <span className="news-wire-title">The Fortnight</span>
        <span className="news-wire-sub">the road to {gameLabel}</span>
      </div>
      <ul className="news-wire-list">
        {lines.map((line, i) => (
          <li key={i} className={`news-wire-item side-${line.side.toLowerCase()} kind-${line.kind}`}>
            <span className="news-wire-tag">{line.tag}</span>
            <span className="news-wire-text">{line.text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
