import type { BoardOutcome } from '../../coach'
import type { Venue } from '../../engine'
import type { OffseasonReport } from '../../dynasty'
import type { Book } from '../../legends'
import { recordLine, statues } from '../../legends'
import { Page } from '../components/Page'
import { Statue } from '../components/Statues'
import './OffseasonScreen.css'

interface OffseasonScreenProps {
  venue: Venue
  wet: boolean
  report: OffseasonReport
  /** The board's annual review — a survival line, or the sacking and the succession. */
  board?: BoardOutcome | null
  /** What the men bowing out did for you. */
  book: Book
  onContinue: () => void
}

/**
 * The off-season — the dynasty's theatre. The season just ended hardens into history here:
 * the men who bow out get their farewell, the summer's movers get a line, and the era gets
 * its scoreboard before the next campaign opens.
 */
export function OffseasonScreen({ venue, wet, report, board, book, onContinue }: OffseasonScreenProps) {
  return (
    <Page venue={venue} wet={wet}>
      <div className="offseason-screen">
      <header className="offseason-header">
        <p className="offseason-kicker">The {report.endedYear} season is in the books</p>
        <h1 className="offseason-title">The off-season</h1>
        <p className="offseason-era">{report.eraLine}</p>
      </header>

      {board && (
        <section className={`board-verdict ${board.sacked ? 'sacked' : ''}`} aria-label="Board review">
          <div className="board-verdict-label">{board.sacked ? 'The board has acted' : 'The board meets'}</div>
          <p className="board-verdict-line">{board.statement}</p>
          {board.sacked && board.era && board.successor && (
            <>
              <p className="board-era-line">
                The {board.era.coachName} era: {board.era.fromYear}–{board.era.toYear}, {board.era.seasons}{' '}
                {board.era.seasons === 1 ? 'season' : 'seasons'}, {board.era.shields}{' '}
                {board.era.shields === 1 ? 'shield' : 'shields'}
              </p>
              <p className="board-successor">
                Incoming: <strong>{board.successor.name}</strong> — {board.successor.billing}.
              </p>
            </>
          )}
        </section>
      )}

      {report.retirements.length > 0 ? (
        <section className="offseason-retirements" aria-label="Retirements">
          <h2>Hanging up the boots</h2>
          {[...report.retirements]
            .sort((a, b) => Number(!!book.men[b.id]?.statue) - Number(!!book.men[a.id]?.statue))
            .map((r) => {
              const record = book.men[r.id]
              return (
                <div key={r.id} className={`retirement-card ${record?.statue ? 'bronze' : ''}`}>
                  {record?.statue && <Statue order={statues(book).findIndex((m) => m.id === r.id)} />}
                  <div>
                    <div className="retirement-name">
                      {r.name} <span className="retirement-meta">{r.position}, {r.age}</span>
                    </div>
                    <p className="retirement-farewell">{r.farewell}</p>
                    {record && <p className="retirement-record">For you: {recordLine(record)}.</p>}
                    {record?.statue && (
                      <p className="retirement-bronze">They’re casting him in bronze. He’ll stand outside Suncorp for good.</p>
                    )}
                  </div>
                </div>
              )
            })}
        </section>
      ) : (
        <p className="offseason-quiet">No retirements this summer. The whole squad goes around again.</p>
      )}

      {report.rookieClass.length > 0 && (
        <section className="offseason-rookies" aria-label="Rookie class">
          <h2>The next generation</h2>
          {report.rookieClass.map((r) => (
            <div key={r.id} className="rookie-card">
              <div className="rookie-name">
                {r.name} <span className="rookie-meta">{r.age}, {r.club}, {r.positions}</span>
              </div>
              <p className="rookie-note">{r.note}</p>
            </div>
          ))}
        </section>
      )}

      {(report.nswRetirements.length > 0 || report.nswCoachLine) && (
        <section className="offseason-nsw" aria-label="Across the border">
          <h2>Across the border</h2>
          {report.nswRetirements.map((r) => (
            <p key={r.name} className="nsw-change">
              <strong>{r.name}</strong> retires at {r.age} — the Blues blood <strong>{r.replacedBy}</strong> in his place.
            </p>
          ))}
          {report.nswCoachLine && <p className="nsw-change coach">{report.nswCoachLine}</p>}
        </section>
      )}

      {(report.risers.length > 0 || report.faders.length > 0) && (
        <section className="offseason-movers" aria-label="Summer form">
          <h2>The summer</h2>
          <div className="movers-cols">
            {report.risers.length > 0 && (
              <div className="movers-col">
                <div className="movers-label up">On the rise</div>
                {report.risers.map((m) => (
                  <p key={m.name}>
                    <strong>{m.name}</strong> — {m.note}
                  </p>
                ))}
              </div>
            )}
            {report.faders.length > 0 && (
              <div className="movers-col">
                <div className="movers-label down">Feeling the miles</div>
                {report.faders.map((m) => (
                  <p key={m.name}>
                    <strong>{m.name}</strong> — {m.note}
                  </p>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <div className="offseason-actions">
        <button className="btn go" onClick={onContinue}>
          Begin the {report.nextYear} campaign
        </button>
      </div>
      </div>
    </Page>
  )
}
