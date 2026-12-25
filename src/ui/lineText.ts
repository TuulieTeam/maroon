import type { MatchEvent } from '../engine'

/** A call reads as what you decided, not as the question all over again. */
export function lineText(event: MatchEvent): string {
  if (event.type !== 'DECISION') return event.commentary
  const chosen = event.decision?.options.find((o) => o.id === event.chosen)
  return `${event.decision?.title.replace(/[?.!]?$/, (m) => m || '.')} Your call: ${chosen?.label.toLowerCase()}.`
}
