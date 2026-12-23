import { GAME_URL } from '../gameUrl'
import type { DailyChallenge } from './dailyChallenge'
import { challengeFromSeed } from './dailyChallenge'

/**
 * The Gauntlet — "same match, your team sheet". A mate's link carries a seed; the challenge it
 * builds is EXACTLY the one they played (same Blues, ground, twist, and seeded play stream), so the
 * only variable is who picked and coached it better. Scores and the series ride along in `duel.ts`.
 */
export function gauntletFromParam(g: string | null): DailyChallenge | null {
  if (!g) return null
  const seed = Number.parseInt(g, 10)
  if (!Number.isFinite(seed) || seed < 0) return null
  return challengeFromSeed(seed >>> 0, 'gauntlet')
}

/** The link that throws the same match at a mate. */
export function gauntletUrl(seed: number): string {
  return `${GAME_URL}?g=${seed >>> 0}`
}
