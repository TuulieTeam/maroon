import type { MatchResult } from '../../engine'
import type { BackPage, PressExchange } from '../../coach'
import type { FeatMint, NearMiss } from '../../feats'
import type { SeriesState } from '../../series'
import { BackPagePanel, PressConferencePanel } from '../components/BackPagePanel'
import { ResultScene } from '../components/ResultScene'
import type { PlayedMatch } from '../components/ResultScene'
import { SeriesScoreboard } from '../components/SeriesScoreboard'

interface ResultScreenProps extends PlayedMatch {
  gameLabel: string
  /** Series state AFTER this game has been folded in — drives the standings + the continue button. */
  seriesState: SeriesState
  /** Feats earned by this game (and, on a series-ending game, the series) — the toast moment. */
  featMints?: FeatMint[]
  /** This run's quantifiable almost-theres — the "so close" tease under the toasts. */
  nearMisses?: NearMiss[]
  /** The morning-after back page — the paper's pre-game position, settled by this result. */
  backPage?: BackPage | null
  /** The coach fronting the press after the game. */
  pressConference?: PressExchange[]
  /** Whoever holds the clipboard this era — labels the presser. */
  coachSurname?: string
  onContinue: () => void
}

function verdict(result: MatchResult, gameLabel: string): { mood: 'win' | 'loss' | 'draw'; verdict: string; flavour: string } {
  if (result.winner === 'QLD') return { mood: 'win', verdict: `QUEENSLAND WIN ${gameLabel.toUpperCase()}`, flavour: 'The whole state erupts. Your 19 got the job done.' }
  if (result.winner === 'NSW') return { mood: 'loss', verdict: `The Blues take ${gameLabel}`, flavour: 'A long trip home for the Maroons. Where did it slip away?' }
  return { mood: 'draw', verdict: 'A STALEMATE', flavour: 'Eighty minutes, nothing in it. Origin at its tightest.' }
}

/** What the single continue button says, given how this game changed the series. */
function continueLabel(state: SeriesState): string {
  if (state.status === 'complete') return 'To the series wrap'
  if (state.seriesWinner != null) return 'Shield decided — to the series hub'
  return 'To the series hub'
}

export function ResultScreen({ gameLabel, seriesState, backPage, pressConference = [], coachSurname, onContinue, ...match }: ResultScreenProps) {
  return (
    <ResultScene
      {...match}
      {...verdict(match.result, gameLabel)}
      standing={<SeriesScoreboard state={seriesState} />}
      papers={
        <>
          {backPage && <BackPagePanel page={backPage} settled />}
          <PressConferencePanel exchanges={pressConference} coachSurname={coachSurname} />
        </>
      }
      actions={<button type="button" className="btn-primary" onClick={onContinue}>{continueLabel(seriesState)}</button>}
    />
  )
}
