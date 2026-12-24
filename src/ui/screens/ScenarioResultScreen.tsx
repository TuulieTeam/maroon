import { buildScenarioShareCard } from '../../scenarios'
import type { ScenarioDef } from '../../scenarios'
import type { FeatMint, NearMiss } from '../../feats'
import { ResultScene } from '../components/ResultScene'
import type { PlayedMatch } from '../components/ResultScene'
import { ShareCard } from '../components/ShareCard'

interface ScenarioResultScreenProps extends PlayedMatch {
  def: ScenarioDef
  /** Whether THIS run met the win condition (winning alone isn't always enough). */
  passed: boolean
  detail?: string
  /** Completed runs including this one. */
  attempts: number
  featMints?: FeatMint[]
  /** This run's quantifiable almost-theres — the "so close" tease under the toasts. */
  nearMisses?: NearMiss[]
  /** Replay the exact same pinned match — the learnable-puzzle loop. */
  onRunBack: () => void
  onContinue: () => void
}

/**
 * The scenario wrap. The verdict is keyed to the WIN CONDITION, not the scoreboard — winning the
 * game but missing the condition is its own heartbreak ("won, but not like that"), and that gap is
 * what makes a scenario more than a re-skinned match.
 */
export function ScenarioResultScreen({ def, passed, detail, attempts, onRunBack, onContinue, ...match }: ScenarioResultScreenProps) {
  const { finalScore, winner } = match.result
  const won = winner === 'QLD'
  return (
    <ResultScene
      {...match}
      mood={passed ? 'win' : 'loss'}
      verdict={passed ? 'CONDITION MET' : won ? 'WON — BUT NOT LIKE THAT' : 'SCENARIO FAILED'}
      flavour={
        passed
          ? detail ?? 'History answered. It goes in the ledger.'
          : won
            ? `The win came, the deed didn't: ${def.winLabel.toLowerCase().replace(/\.$/, '')}. Same match, run it back.`
            : 'The same match is waiting. Change the side or the plan and run it back.'
      }
      standing={
        <div className="result-facts">
          <strong>🎯 {def.title}</strong>
          <span>{def.winLabel}</span>
          <span>Attempt {attempts}{passed && ' · conquered'}</span>
        </div>
      }
      tabs={[{ id: 'share', label: 'Share it', body: <ShareCard text={buildScenarioShareCard(def, finalScore, winner, passed, detail)} /> }]}
      actions={
        <>
          <button type="button" className={passed ? 'btn-primary' : 'btn-ghost'} onClick={onContinue}>Pick another night</button>
          {!passed && <button type="button" className="btn-primary" onClick={onRunBack}>Run it back · same match</button>}
        </>
      }
    />
  )
}
