import type { Book, ManRecord } from '../../legends'
import { LEGEND, leaders, legendPoints, recordLine, statues } from '../../legends'
import { useIbis } from '../hooks/useIbis'
import { Statue } from './Statues'
import './HonoursBoard.css'

function Leaders({ title, men, by }: { title: string; men: ManRecord[]; by: 'games' | 'tries' }) {
  if (men.length === 0) return null
  return (
    <div>
      <h3>{title}</h3>
      <ol>
        {men.map((m) => (
          <li key={m.id}>
            <span>{m.name}</span>
            <span>{m[by]}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** What the men you picked have done for you. Nothing on the wall until somebody's played. */
export function HonoursBoard({ book }: { book: Book }) {
  const bronze = statues(book)
  const ibis = useIbis(bronze.length)
  const games = leaders(book, 'games')
  if (games.length === 0) return null
  // The next man worth a plinth, once he's close enough that picking him again might do it.
  const next = Object.values(book.men)
    .filter((m) => !m.retired && legendPoints(m) >= LEGEND.statue * 0.7)
    .sort((a, b) => legendPoints(b) - legendPoints(a))[0]

  return (
    <section className="honours" aria-labelledby="honours-title">
      <h2 id="honours-title">Your Maroons</h2>
      {bronze.length > 0 && (
        <ul className="honours-bronze" aria-label="In bronze outside Suncorp">
          {bronze.map((m, i) => (
            <li key={m.id}>
              <Statue order={i} bird={i === ibis} />
              <strong>{m.name}</strong>
              <span>
                {m.firstYear === m.lastYear ? m.firstYear : `${m.firstYear}–${m.lastYear}`}
              </span>
              <span>{recordLine(m)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="honours-lists">
        <Leaders title="Most games" men={games} by="games" />
        <Leaders title="Most tries" men={leaders(book, 'tries')} by="tries" />
      </div>
      {next && (
        <p className="honours-next">
          {legendPoints(next) >= LEGEND.statue
            ? `${next.name} has done enough. When he hangs them up, there’s a plinth waiting outside Suncorp.`
            : `${next.name} isn’t far off a statue: ${recordLine(next)}.`}
        </p>
      )}
    </section>
  )
}
