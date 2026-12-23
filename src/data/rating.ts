import type { Player } from './types'

/**
 * THE overall rating: the plain mean of the five combat attributes. This is the exact number the
 * auto-picker ranks by, the storyline engine calls a star, and the NSW re-seat promotes on — so the
 * OVR shown on a player card is honest to how the game actually values the man. Goal-kicking and
 * stamina are deliberately outside it (they're role tools, not combat class).
 */
export function playerOverall(p: Player): number {
  return (p.attrs.attack + p.attrs.defence + p.attrs.speed + p.attrs.hands + p.attrs.composure) / 5
}
