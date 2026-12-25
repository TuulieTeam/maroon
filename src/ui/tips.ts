import type { DecisionKind } from '../engine'

/** Said once each, the first time a coach meets that kind of call, and never again. */
const TIPS: Partial<Record<DecisionKind, string>> = {
  LAST_TACKLE: 'That line by the glasses is what you’ve spotted from the box. Work out what it means and the odds swing your way.',
  PENALTY: 'The two keeps the scoreboard ticking over. Touch gets you a fresh set further up the field.',
  AWAY: 'Check the pitch too. It shows who’s where.',
  CHALLENGE: 'You get one. Win it and you keep it.',
  TEAM_TALK: 'Fit the talk to the half they just played. The right one does a lot more.',
}

const KEY = 'maroon.tips.v1'

function heard(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((k) => typeof k === 'string') : []
  } catch {
    return []
  }
}

export function tipFor(kind: DecisionKind): string | undefined {
  return heard().includes(kind) ? undefined : TIPS[kind]
}

export function tipHeard(kind: DecisionKind): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...heard(), kind])]))
  } catch {
    // They'll hear it again next time. No harm done.
  }
}
