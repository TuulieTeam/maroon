import type { CoachCall, MatchEvent } from '../engine'

/** A moment that gave something away, and whether the coach punished it. */
export interface Read {
  clue: string
  right: boolean
  /** One line, ready to show. */
  verdict: string
}

export function readOf(e: MatchEvent): Read | undefined {
  const d = e.decision
  const on = d?.options.find((o) => o.id === d.on)
  if (!d?.read || !on) return undefined
  const right = e.chosen === on.id
  const verdict =
    d.kind === 'TEAM_TALK'
      ? right
        ? 'That’s what they needed to hear.'
        : `They needed something else: ${on.label.toLowerCase()}.`
      : right
        ? 'Good read.'
        : `${on.label} was on.`
  return { clue: d.read, right, verdict }
}

/** How many moments gave something away, and how many the coach punished. Only counts calls they made. */
export function readCount(events: MatchEvent[], calls: CoachCall[]): { right: number; total: number } {
  const answered = new Set(calls.filter((c) => c.type === 'DECIDE').map((c) => c.atSeq))
  const reads = events
    .filter((e) => answered.has(e.seq))
    .map(readOf)
    .filter((r) => r !== undefined)
  return { right: reads.filter((r) => r.right).length, total: reads.length }
}
