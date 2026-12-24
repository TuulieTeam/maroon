import { useState } from 'react'
import { cleanName, duelCard, loadName, saveName, settle } from '../../daily'
import type { DailyChallenge, Duel, Settled, Turn } from '../../daily'
import { ResultScene } from '../components/ResultScene'
import type { PlayedMatch } from '../components/ResultScene'
import { ShareCard } from '../components/ShareCard'
import './DailyScreens.css'

interface GauntletResultScreenProps extends PlayedMatch {
  challenge: DailyChallenge
  duel: Duel
  /** Your go that counts: the first one you had at this match. */
  mine: Turn
  /** Set the next leg: you play it first, then send it. */
  onNextLeg: (legs: Duel['legs']) => void
  onContinue: () => void
}

/** Head to head. The Blues are just how you keep score. */
export function GauntletResultScreen({ challenge, duel, mine, onNextLeg, onContinue, ...match }: GauntletResultScreenProps) {
  const [name, setName] = useState(() => loadName() ?? '')
  const me = cleanName(name)
  const settled = settle(duel, mine)
  const { qld, nsw } = match.result.finalScore
  const replay = mine.score.qld !== qld || mine.score.nsw !== nsw
  const rival = duel.rival ?? 'Your mate'

  return (
    <ResultScene
      {...match}
      mood={settled ? ({ you: 'win', them: 'loss', level: 'draw' } as const)[settled.leg] : match.result.winner === 'QLD' ? 'win' : 'loss'}
      verdict={headline(settled, rival)}
      flavour={settled ? standing(settled, rival) : 'That’s the mark. Now send it to somebody.'}
      start="duel"
      tabs={[{
        id: 'duel',
        label: 'The duel',
        body: (
          <>
            {replay && (
              <p className="duel-note">
                First go counts, and yours was {mine.score.qld}–{mine.score.nsw}. That’s the one on the card.
              </p>
            )}

            {settled && duel.theirs && (
              <table className="duel-table">
                <caption className="sr-only">You against {rival}</caption>
                <thead>
                  <tr>
                    <td />
                    <th scope="col">{me ?? 'You'}</th>
                    <th scope="col">{rival}</th>
                  </tr>
                </thead>
                <tbody>
                  <Row label="Score" values={[mine, duel.theirs].map((t) => `${t.score.qld}–${t.score.nsw}`)} />
                  <Row label="Margin" values={[mine, duel.theirs].map((t) => signed(t.score.qld - t.score.nsw))} />
                  <Row label="Good reads" values={[mine, duel.theirs].map((t) => (t.reads?.total ? `${t.reads.right} of ${t.reads.total}` : '–'))} />
                  <Row label="Legs won" values={[String(settled.legs.you), String(settled.legs.them)]} />
                </tbody>
              </table>
            )}

            <label className="duel-name">
              Your name on the card
              <input
                type="text"
                value={name}
                maxLength={14}
                autoComplete="off"
                placeholder="A nickname will do"
                onChange={(e) => {
                  setName(e.target.value)
                  saveName(e.target.value)
                }}
              />
            </label>

            <ShareCard
              label={settled ? 'Let them know' : 'Send it to a mate'}
              text={duelCard(challenge.seed, `at ${challenge.venue.groundShort}`, me, mine, duel)}
            />

            {settled && <p className="duel-note">Next one’s yours to set: play it first, then send {duel.rival ?? 'them'} the score to beat.</p>}
          </>
        ),
      }]}
      actions={
        <>
          <button type="button" className={settled ? 'btn-ghost' : 'btn-primary'} onClick={onContinue}>
            {settled ? 'Menu' : 'Back to the menu'}
          </button>
          {settled && (
            <button type="button" className="btn-primary" onClick={() => onNextLeg(settled.series ? { you: 0, them: 0 } : settled.legs)}>
              {settled.series ? 'Go again' : 'Set the next leg'}
            </button>
          )}
        </>
      }
    />
  )
}

function Row({ label, values }: { label: string; values: string[] }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      {values.map((v, i) => (
        <td key={i}>{v}</td>
      ))}
    </tr>
  )
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

function headline(s: Settled | null, rival: string): string {
  if (!s) return 'BEAT THAT'
  if (s.series) return s.series === 'you' ? 'YOU WIN THE SERIES' : `${rival.toUpperCase()} WINS THE SERIES`
  return s.leg === 'you' ? 'YOUR LEG' : s.leg === 'them' ? `${rival.toUpperCase()} TAKES THE LEG` : 'DEAD HEAT'
}

function standing({ legs: { you, them }, series }: Settled, rival: string): string {
  if (series) return series === 'you' ? 'Bragging rights until they ask for another.' : 'You know what you have to do.'
  if (you === them) return you === 0 ? 'Nobody’s on the board yet.' : 'One-all. It goes to a decider.'
  return you > them ? `You lead ${you}–${them}. One more does it.` : `${rival} leads ${them}–${you}. Win the next or it’s over.`
}
