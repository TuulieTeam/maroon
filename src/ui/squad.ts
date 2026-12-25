import type { Player, Position } from '../data/types'
import { POSITION_META } from '../data/positions'

export const ATTR_DEFS: Array<{ key: keyof Player['attrs']; label: string; short: string; color: string }> = [
  { key: 'attack', label: 'Attack', short: 'ATT', color: 'var(--bar-attack)' },
  { key: 'defence', label: 'Defence', short: 'DEF', color: 'var(--bar-defence)' },
  { key: 'speed', label: 'Speed', short: 'SPD', color: 'var(--bar-speed)' },
  { key: 'hands', label: 'Hands', short: 'HND', color: 'var(--bar-hands)' },
  { key: 'composure', label: 'Composure', short: 'CMP', color: 'var(--bar-composure)' },
]

export const surname = (name: string) => name.split(/\s+/).slice(1).join(' ') || name

/** What the spot's called when there's only room for a word. */
export function spotName(position: Position): string {
  if (position.startsWith('INT')) return 'Bench'
  if (position === 'PL' || position === 'PR') return 'Prop'
  if (position === 'SRL' || position === 'SRR') return 'Second row'
  // It says left or right by where it's standing.
  if (position === 'CL' || position === 'CR') return 'Centre'
  if (position === 'WL' || position === 'WR') return 'Wing'
  return POSITION_META[position].label
}

/** What everyone in Queensland calls them. They also happen to be the three who don't fit on a phone. */
const KNOWN_AS: Record<string, string> = { tino: 'Tino', htf: 'Hammer', dce: 'DCE' }

export const knownAs = (man: Player): string => KNOWN_AS[man.id] ?? surname(man.name)
