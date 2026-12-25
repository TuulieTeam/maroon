import type { AttackFocus, AttackStyle, DefenceStyle } from '../engine'

/** The game plan in a coach's words, wherever it's being picked. */
export const FOCUS: Array<{ id: AttackFocus; label: string }> = [
  { id: 'BALANCED', label: 'Spread it' },
  { id: 'LEFT', label: 'Left edge' },
  { id: 'MIDDLE', label: 'Middle' },
  { id: 'RIGHT', label: 'Right edge' },
]
export const STYLE: Array<{ id: AttackStyle; label: string; detail: string }> = [
  { id: 'CONTROL', label: 'Safe hands', detail: 'Fewer errors, fewer breaks. Good against a slide, poor against a rush.' },
  { id: 'BALANCED', label: 'Even', detail: 'Play what’s in front of you.' },
  { id: 'EXPANSIVE', label: 'Throw it', detail: 'More breaks, more dropped ball. Good against a rush, poor against a slide.' },
]
export const DEFENCE: Array<{ id: DefenceStyle; label: string; detail: string }> = [
  { id: 'HOLD', label: 'Hold', detail: 'Keep the line and trust each other.' },
  { id: 'RUSH', label: 'Rush up', detail: 'Force errors and cut metres. Risky if they start throwing it.' },
  { id: 'SLIDE', label: 'Slide', detail: 'Hard to break. You’ll give up metres, and safe footy rolls you.' },
]

/** What the Blues are doing about your attack. */
export function coverWord(points: number): 'loaded up' | 'watching' | 'open' | 'even' {
  if (points >= 3) return 'loaded up'
  if (points >= 1.2) return 'watching'
  return points <= -1 ? 'open' : 'even'
}
