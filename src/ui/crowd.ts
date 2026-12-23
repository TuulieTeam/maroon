import type { Venue } from '../engine'

/** How much of the house is in blue: the MCG splits down the middle, Sydney is Sydney. */
export function blueCrowdAt(venue: Venue | undefined): number {
  return venue?.id === 'MCG' ? 0.5 : venue?.homeSide === 'NSW' ? 0.75 : 0.2
}
