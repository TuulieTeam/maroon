import type { Score } from '../engine'
import { gauntletUrl } from './gauntlet'

/**
 * You against a mate, best of three, by text message. There's no server: everything a duel needs to
 * know rides in the link. Whoever goes first plays the match and sends their score with it; the other
 * plays the same match, and the winner of the leg is whoever finished further in front of the Blues.
 */
export interface Turn {
  score: Score
  /** Moments read right, out of the ones that gave something away. */
  reads?: { right: number; total: number }
}

export interface Duel {
  /** Who sent it. */
  rival?: string
  /** What they did in this match. Absent when you're the one going first. */
  theirs?: Turn
  /** Legs won before this one. */
  legs: { you: number; them: number }
}

export const LEGS_TO_WIN = 2
export const NEW_DUEL: Duel = { legs: { you: 0, them: 0 } }
const NAME_LENGTH = 14

/** Names come out of links, so: short, one line, nothing clever. */
export function cleanName(raw: string | null | undefined): string | undefined {
  const name = (raw ?? '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim()
  return name || undefined
}

/** "18-12" to [18, 12]. Anything else, or anything silly, is null. */
function pair(raw: string | null, max: number): [number, number] | null {
  const m = /^(\d{1,3})-(\d{1,3})$/.exec(raw ?? '')
  if (!m) return null
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a <= max && b <= max ? [a, b] : null
}

export function duelFromParams(params: URLSearchParams): Duel {
  const score = pair(params.get('s'), 200)
  const reads = pair(params.get('r'), 60)
  const legs = pair(params.get('w'), LEGS_TO_WIN - 1)
  return {
    rival: cleanName(params.get('n')),
    ...(score
      ? {
          theirs: {
            score: { qld: score[0], nsw: score[1] },
            ...(reads && reads[0] <= reads[1] ? { reads: { right: reads[0], total: reads[1] } } : {}),
          },
        }
      : {}),
    // The sender writes the tally their way round.
    legs: legs ? { you: legs[1], them: legs[0] } : { you: 0, them: 0 },
  }
}

/** The link that sends your score, and the match you made it in. */
export function duelUrl(seed: number, me: string | undefined, mine: Turn, legs: Duel['legs']): string {
  const url = new URL(gauntletUrl(seed))
  if (me) url.searchParams.set('n', me)
  url.searchParams.set('s', `${mine.score.qld}-${mine.score.nsw}`)
  if (mine.reads?.total) url.searchParams.set('r', `${mine.reads.right}-${mine.reads.total}`)
  if (legs.you + legs.them > 0) url.searchParams.set('w', `${legs.you}-${legs.them}`)
  return url.toString()
}

/** A leg you're setting, kept in your own address bar so closing the tab doesn't lose the series. */
export function duelQuery(seed: number, duel: Duel): string {
  const q = new URLSearchParams({ g: String(seed) })
  if (duel.rival) q.set('n', duel.rival)
  if (duel.legs.you + duel.legs.them > 0) q.set('w', `${duel.legs.them}-${duel.legs.you}`)
  return `?${q}`
}

const margin = (t: Turn) => t.score.qld - t.score.nsw
const sharpness = (t: Turn) => (t.reads?.total ? t.reads.right / t.reads.total : 0)

/** Further in front of the Blues wins the leg. Same margin: whoever read more of it right. */
export function settleLeg(mine: Turn, theirs: Turn): 'you' | 'them' | 'level' {
  const gap = margin(mine) - margin(theirs) || sharpness(mine) - sharpness(theirs)
  return gap > 0 ? 'you' : gap < 0 ? 'them' : 'level'
}

export interface Settled {
  leg: 'you' | 'them' | 'level'
  legs: Duel['legs']
  /** Set once somebody has two. */
  series?: 'you' | 'them'
}

export function settle(duel: Duel, mine: Turn): Settled | null {
  if (!duel.theirs) return null
  const leg = settleLeg(mine, duel.theirs)
  const legs = { you: duel.legs.you + Number(leg === 'you'), them: duel.legs.them + Number(leg === 'them') }
  const series = legs.you >= LEGS_TO_WIN ? 'you' : legs.them >= LEGS_TO_WIN ? 'them' : undefined
  return { leg, legs, ...(series ? { series } : {}) }
}

/** The next match in the series: a new draw, and the same one for both of you. */
export function nextLegSeed(seed: number): number {
  return Math.imul((seed ^ 0x6d6f6f73) >>> 0, 0x9e3779b1) >>> 0
}

const line = (t: Turn) => `${t.score.qld}–${t.score.nsw}`
const readsLine = (t: Turn) => (t.reads?.total ? `, read ${t.reads.right} of ${t.reads.total}` : '')

/** Sent by whoever goes first: here's the match, here's what I did with it. */
export function throwDownCard(seed: number, where: string, me: string | undefined, mine: Turn, duel: Duel): string {
  const { you, them } = duel.legs
  const rival = duel.rival ?? 'you'
  return [
    you + them > 0 ? `MAROON · Leg ${you + them + 1}, ${you === them ? 'one-all' : `${you}–${them} to ${you > them ? (me ?? 'me') : rival}`}` : 'MAROON · Best of three',
    `${me ?? 'I'} finished ${line(mine)} ${where}${readsLine(mine)}.`,
    'Same match, your team sheet. Beat that:',
    duelUrl(seed, me, mine, duel.legs),
  ].join('\n')
}

/** Sent by whoever answers: how the leg went, and where the series stands. */
export function answerCard(me: string | undefined, mine: Turn, duel: Duel, result: Settled): string {
  const them = duel.rival ?? 'You'
  const us = me ?? 'Me'
  const { you: a, them: b } = result.legs
  const standing = result.series
    ? `${result.series === 'you' ? us : them} ${result.series === 'them' && !duel.rival ? 'win' : 'wins'} the series ${Math.max(a, b)}–${Math.min(a, b)}.`
    : a === b
      ? a === 0 ? 'Nothing in it. Still to play for.' : 'One-all. Decider to come.'
      : `${a > b ? us : them} ${a < b && !duel.rival ? 'lead' : 'leads'} ${Math.max(a, b)}–${Math.min(a, b)}.`
  return ['MAROON · Best of three', `${us} ${line(mine)}  v  ${them} ${line(duel.theirs!)}`, standing].join('\n')
}

/** Whichever card this go calls for: a mark to beat, or an answer to one. */
export function duelCard(seed: number, where: string, me: string | undefined, mine: Turn, duel: Duel): string {
  const settled = settle(duel, mine)
  return settled ? answerCard(me, mine, duel, settled) : throwDownCard(seed, where, me, mine, duel)
}

// ---- What this device remembers: your name, and your first go at each match. ----

const NAME_KEY = 'maroon.name.v1'
const GOES_KEY = 'maroon.duels.v1'
const GOES_KEPT = 40

export function loadName(): string | undefined {
  try {
    return cleanName(localStorage.getItem(NAME_KEY))
  } catch {
    return undefined
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, cleanName(name) ?? '')
  } catch {
    // They'll be asked again. No harm done.
  }
}

function loadGoes(): Array<{ seed: number; turn: Turn }> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(GOES_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((g) => typeof g?.seed === 'number' && typeof g?.turn?.score?.qld === 'number' && typeof g?.turn?.score?.nsw === 'number') : []
  } catch {
    return []
  }
}

/** Your first go at a match is the one that counts. Returns it, whether or not this was it. */
export function firstGo(seed: number, turn: Turn): Turn {
  const goes = loadGoes()
  const before = goes.find((g) => g.seed === seed)
  if (before) return before.turn
  try {
    localStorage.setItem(GOES_KEY, JSON.stringify([...goes, { seed, turn }].slice(-GOES_KEPT)))
  } catch {
    // Can't be remembered, so this one counts.
  }
  return turn
}

export function goAt(seed: number): Turn | undefined {
  return loadGoes().find((g) => g.seed === seed)?.turn
}
