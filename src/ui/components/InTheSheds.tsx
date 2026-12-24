import type { SquadMoment } from '../../legends'
import './InTheSheds.css'

/** Before they run out: the first jerseys, and the men who've been there the longest. */
export function InTheSheds({ moments }: { moments: SquadMoment[] }) {
  if (moments.length === 0) return null
  return (
    <section className="sheds" aria-labelledby="sheds-title">
      <h2 id="sheds-title">In the sheds</h2>
      <ul>
        {moments.map((m) => (
          <li key={m.id} className={m.kind}>
            <span className="sheds-jersey" aria-hidden="true">
              {m.jersey}
            </span>
            <div>
              <strong>{m.kind === 'debut' ? `${m.name} gets his first Queensland jersey` : m.name}</strong>
              <p>{m.line}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
