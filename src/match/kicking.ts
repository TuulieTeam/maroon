import type { Shot, Strike } from '../engine'

/**
 * Taking the kick yourself. The aim swings across the posts and you strike it when it's between them:
 * inside is always good, outside is always a miss, and the paint is a coin toss. Never a perfect strike
 * that misses, never a shank that sneaks in.
 *
 * The kicker still matters. The window is sized so that somebody with ordinary timing lands about as
 * many as he would, so a good boot in front is a gimme and a prop from the sideline is not.
 */
export const KICKING = {
  /** How far out ordinary timing is, in ms (one standard deviation). */
  timing: 50,
  /** Just outside the post, as a share of half the gap: this much is paint. */
  paint: 0.3,
  /** How far the aim swings either side of straight, in scene pixels. */
  swing: 104,
}

export interface Aim {
  /** Middle of the posts, in pixels right of straight ahead. */
  posts: number
  /** Half the gap between the posts, in pixels. */
  half: number
  /** Swing rate, radians per ms. */
  rate: number
}

/** z where a normal sits within ±z with probability p (Winitzki's inverse erf). */
function spread(p: number): number {
  const l = Math.log(1 - p * p)
  const a = 0.147
  const k = 2 / (Math.PI * a) + l / 2
  return Math.SQRT2 * Math.sqrt(Math.sqrt(k * k - l / a) - k)
}

export function aimFor(shot: Pick<Shot, 'odds' | 'metresOut' | 'from'>): Aim {
  const half = Math.min(27, Math.max(13, 34 - shot.metresOut * 0.45))
  // From the left, the posts are away to the right.
  const posts = shot.from === 'LEFT' ? 38 : shot.from === 'RIGHT' ? -38 : 0
  // Half the paint goes in, so the honest edge of the target is halfway across it.
  const halfMs = (KICKING.timing * spread(Math.min(0.95, Math.max(0.1, shot.odds)))) / (1 + KICKING.paint / 2)
  const slope = Math.sqrt(1 - (posts / KICKING.swing) ** 2)
  return { posts, half, rate: half / halfMs / (KICKING.swing * slope) }
}

/** Where the aim points `ms` after the swing starts. `start` is where in the swing it begins. */
export function aimAt(aim: Aim, ms: number, start: number): number {
  return KICKING.swing * Math.sin(aim.rate * ms + start)
}

export function strikeAt(aim: Aim, x: number): Strike {
  const off = Math.abs(x - aim.posts) / aim.half
  if (off <= 1) return 'IN'
  return off <= 1 + KICKING.paint ? 'POST' : 'WIDE'
}
