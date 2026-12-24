import type { MatchResult } from '../../engine'
import { NEW_DUEL, buildDailyShareCard, challengeFromSeed, dailySeed, formatDateKey, loadName, throwDownCard, twistById } from '../../daily'
import type { DailyRecord, DailySummary } from '../../daily'
import type { FeatMint, NearMiss } from '../../feats'
import { ResultScene } from '../components/ResultScene'
import type { PlayedMatch } from '../components/ResultScene'
import { ShareCard } from '../components/ShareCard'

interface DailyResultScreenProps extends PlayedMatch {
  /** Today's ledger record (already folded in when this screen shows). */
  record: DailyRecord
  /** Streak read AFTER today's result — the number this screen exists to reveal. */
  summary: DailySummary
  /** Feats earned by this daily — the toast moment; first earns also land on the share card. */
  featMints?: FeatMint[]
  /** This run's quantifiable almost-theres — the "so close" tease under the toasts. */
  nearMisses?: NearMiss[]
  onContinue: () => void
}

function verdict(result: MatchResult): { mood: 'win' | 'loss' | 'draw'; verdict: string; flavour: string } {
  if (result.winner === 'QLD') return { mood: 'win', verdict: 'DAILY WON', flavour: 'One attempt, taken. The streak lives another day.' }
  if (result.winner === 'NSW') return { mood: 'loss', verdict: 'DAILY LOST', flavour: 'That was your one shot at today. Tomorrow is a new draw.' }
  return { mood: 'draw', verdict: 'A STALEMATE', flavour: 'No winner in the Daily — and the streak needs wins.' }
}

/** The streak headline: the biggest earned number, or the sting of the reset. */
function streakLine(summary: DailySummary, won: boolean): string {
  if (won && summary.streak > 1) return `🔥 ${summary.streak} days straight`
  if (won) return '🔥 Streak started — day 1'
  if (summary.bestStreak > 0) return `Streak reset · best remains ${summary.bestStreak}`
  return 'The streak starts with tomorrow’s win.'
}

/** The Daily's full time: today's verdict, what it did to the streak, the brag to copy, and the way home. */
export function DailyResultScreen({ record, summary, onContinue, ...match }: DailyResultScreenProps) {
  const challenge = challengeFromSeed(dailySeed(record.dateKey), record.dateKey)
  const newFeatNames = (match.featMints ?? []).filter((m) => m.isFirst).map((m) => m.def.name)
  return (
    <ResultScene
      {...match}
      {...verdict(match.result)}
      standing={
        <div className="result-facts">
          <strong>{streakLine(summary, match.result.winner === 'QLD')}</strong>
          <span>best {summary.bestStreak} · won {summary.wins}/{summary.played} all-time</span>
          <span>{formatDateKey(record.dateKey)} · ⚡ {twistById(record.twistId).label}</span>
        </div>
      }
      tabs={[{
        id: 'share',
        label: 'Share it',
        body: (
          <>
            <ShareCard text={buildDailyShareCard(record, summary, newFeatNames)} />
            {/* Throw this EXACT match at a mate: same Blues, same twist, same seed, and your score to beat. */}
            <ShareCard
              label="Challenge a mate to it"
              text={throwDownCard(challenge.seed, `at ${challenge.venue.groundShort}`, loadName(), { score: record.finalScore }, NEW_DUEL)}
            />
          </>
        ),
      }]}
      actions={<button type="button" className="btn-primary" onClick={onContinue}>Back to the hub</button>}
    />
  )
}
