import type { VenueId } from '../engine'

/** How often it's wet, by ground. Brisbane in winter is mostly dry; Sydney and Melbourne have no such manners. */
const RAIN: Record<VenueId, number> = { SUNCORP: 0.12, ACCOR_SYD: 0.24, MCG: 0.24 }

/** Known when you pick the side, and the same for everyone playing the same match. */
export function isWet(seed: number, venue: VenueId): boolean {
  let h = (seed ^ 0x7261696e) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 < RAIN[venue]
}

export const FORECAST = 'Rain, and plenty of it. Expect dropped ball and harder kicks at goal. Safe hands travel, and a high bomb is worth putting up.'
