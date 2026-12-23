import { buildAutoLineup } from '../../data/autoSelect'
import { QLD_SQUAD } from '../../data/qldSquad'
import type { Player, Position } from '../../data/types'
import type { GamePlan, SelectedTeam } from '../../engine'
import type { ScenarioDef } from '../types'

/**
 * The reference side the winnability guard fields: the auto-selector's best legal 19+2 from the
 * post-constraint pool, kicker = best boot in the side. This is what "provably winnable" means —
 * a solid, position-correct side (not a perfect one) meets the win condition on the pinned seed.
 */
export function referenceTeam(def: ScenarioDef): SelectedTeam {
  const out = new Set(def.constraint?.ruledOut?.(QLD_SQUAD) ?? [])
  const pool = QLD_SQUAD.filter((p) => !out.has(p.id))
  const auto = buildAutoLineup(pool)
  const byId = new Map(pool.map((p) => [p.id, p]))
  const lineup = {} as Record<Position, Player>
  for (const [pos, id] of Object.entries(auto)) {
    const player = id ? byId.get(id) : undefined
    if (player) lineup[pos as Position] = player
  }
  const kicker = [...Object.values(lineup)].sort((a, b) => b.goalKicking - a.goalKicking)[0]
  return { side: 'QLD', lineup, kickerId: kicker.id }
}

/** One opening plan known to win each coached scenario on its pinned seed. Test-only: it's the answer key. */
export const PROVEN_PLANS: Record<string, GamePlan> = {
  'neville-nobodies': { focus: 'BALANCED', style: 'CONTROL', defence: 'SLIDE' },
  'hold-the-cauldron': { focus: 'LEFT', style: 'CONTROL', defence: 'HOLD' },
  'half-a-chance': { focus: 'BALANCED', style: 'CONTROL', defence: 'HOLD' },
  'wall-at-the-g': { focus: 'BALANCED', style: 'CONTROL', defence: 'HOLD' },
  'kids-crusade': { focus: 'BALANCED', style: 'BALANCED', defence: 'RUSH' },
  'answer-the-ambush': { focus: 'BALANCED', style: 'CONTROL', defence: 'HOLD' },
  'immortal-territory': { focus: 'LEFT', style: 'CONTROL', defence: 'HOLD' },
  'the-shutout': { focus: 'BALANCED', style: 'EXPANSIVE', defence: 'SLIDE' },
}
