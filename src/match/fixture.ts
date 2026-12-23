import { DEFAULT_PLAN, simulateMatch } from '../engine'
import type { CoachCall, GamePlan, MatchResult, MatchSetup } from '../engine'

/** Everything needed to play (or replay) one match: the sheet, the seed, and the opening plan. */
export interface Fixture {
  setup: MatchSetup
  seed: number
  plan: GamePlan
}

/** What the coach did, handed back with the final result. */
export interface CoachLog {
  plan: GamePlan
  calls: CoachCall[]
}

export function playFixture(fixture: Fixture, calls: CoachCall[], rebounce?: { atSeq: number; seed: number }): MatchResult {
  return simulateMatch({ ...fixture.setup, coaching: { plan: fixture.plan, calls, rebounce } }, fixture.seed)
}

const PLAN_KEY = 'maroon.plan.v1'
const FOCUS = ['BALANCED', 'LEFT', 'MIDDLE', 'RIGHT']
const STYLE = ['CONTROL', 'BALANCED', 'EXPANSIVE']
const DEFENCE = ['HOLD', 'RUSH', 'SLIDE']

/** The last plan you sent them out with. Anything unreadable falls back to the balanced one. */
export function loadPlan(): GamePlan {
  try {
    const raw = JSON.parse(localStorage.getItem(PLAN_KEY) ?? 'null') as Partial<GamePlan> | null
    if (raw && FOCUS.includes(raw.focus!) && STYLE.includes(raw.style!) && DEFENCE.includes(raw.defence!)) {
      return { focus: raw.focus!, style: raw.style!, defence: raw.defence! }
    }
  } catch {
    // Storage blocked or corrupt: play on with the default.
  }
  return DEFAULT_PLAN
}

export function savePlan(plan: GamePlan): void {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan))
  } catch {
    // Not worth interrupting a match over.
  }
}
