import type { VenueId } from '../../engine'

/**
 * The ground itself, as numbers: where every seat is. Metres throughout. The middle of halfway is the
 * origin, x runs from Queensland's line (-50) to New South Wales' (+50), z runs from the far touchline
 * (-34) to the near one (+34), and y is up.
 *
 * Every seat is a pixel. That's the whole trick of this place: a full house can hold up cards and spell
 * things, so the crowd does the job the banners used to.
 */
export const PITCH = { halfLength: 50, inGoal: 9, halfWidth: 34 }

interface Tier {
  rows: number
  /** Height and depth of each step, in metres. */
  rise: number
  deep: number
  /** How far up and back from the end of the tier below this one starts. */
  up: number
  back: number
}

export interface Bowl {
  id: VenueId
  /** What it holds. Every one of these gets a seat, and somebody in it. */
  capacity: number
  /** Half the length and width of the hole in the middle, and how round its corners are. */
  halfX: number
  halfZ: number
  corner: number
  tiers: Tier[]
  /** Light towers over the top, or lights along the roof. */
  towers: boolean
}

export const BOWLS: Record<VenueId, Bowl> = {
  // Lang Park is a box, and they're right on top of you.
  SUNCORP: {
    id: 'SUNCORP', capacity: 52_500, halfX: 66, halfZ: 43, corner: 16, towers: false,
    tiers: [
      { rows: 26, rise: 0.42, deep: 0.82, up: 1.4, back: 0 },
      { rows: 12, rise: 0.52, deep: 0.84, up: 3, back: -2 },
      { rows: 30, rise: 0.6, deep: 0.84, up: 3.2, back: -2 },
    ],
  },
  ACCOR_SYD: {
    id: 'ACCOR_SYD', capacity: 83_500, halfX: 74, halfZ: 53, corner: 38, towers: false,
    tiers: [
      { rows: 34, rise: 0.4, deep: 0.84, up: 1.6, back: 0 },
      { rows: 16, rise: 0.52, deep: 0.86, up: 3.2, back: -2 },
      { rows: 36, rise: 0.62, deep: 0.86, up: 3.4, back: -2 },
    ],
  },
  // Built for cricket, so there's a paddock between you and the play.
  MCG: {
    id: 'MCG', capacity: 100_024, halfX: 82, halfZ: 66, corner: 62, towers: true,
    tiers: [
      { rows: 38, rise: 0.38, deep: 0.84, up: 1.4, back: 0 },
      { rows: 14, rise: 0.5, deep: 0.86, up: 3.2, back: -2 },
      { rows: 40, rise: 0.62, deep: 0.86, up: 3.4, back: -2 },
    ],
  },
}

export interface Spot {
  x: number
  z: number
  /** Pointing back at the pitch. */
  nx: number
  nz: number
  /** 0 the far stand, 1 the right end, 2 the near side, 3 the left end. */
  side: 0 | 1 | 2 | 3
  /** Metres along from the middle of that stand, left to right as you look at it from the grass. */
  along: number
}

export function perimeter(bowl: Bowl, back: number): number {
  const { straightX, straightZ, r } = sides(bowl, back)
  return 4 * (straightX + straightZ) + 2 * Math.PI * r
}

const sides = (bowl: Bowl, back: number) => ({
  straightX: bowl.halfX - bowl.corner,
  straightZ: bowl.halfZ - bowl.corner,
  r: bowl.corner + back,
})

/** Walk `at` metres round the ring from the middle of the far stand, heading right. */
export function spotAt(bowl: Bowl, back: number, at: number): Spot {
  const { straightX: sx, straightZ: sz, r } = sides(bowl, back)
  const total = perimeter(bowl, back)
  const quarter = total / 4
  // Half a turn is the same walk mirrored, so only half the ring needs working out.
  let a = ((at % total) + total) % total
  const flip = a >= total / 2 ? -1 : 1
  if (flip < 0) a -= total / 2
  const arc = (Math.PI / 2) * r
  let x: number, z: number, nx: number, nz: number
  if (a <= sx) [x, z, nx, nz] = [a, -(sz + r), 0, 1]
  else if (a <= sx + arc) {
    const t = (a - sx) / r
    ;[x, z, nx, nz] = [sx + Math.sin(t) * r, -(sz + Math.cos(t) * r), -Math.sin(t), Math.cos(t)]
  } else if (a <= sx + arc + 2 * sz) [x, z, nx, nz] = [sx + r, -sz + (a - sx - arc), -1, 0]
  else if (a <= sx + 2 * arc + 2 * sz) {
    const t = (a - sx - arc - 2 * sz) / r
    ;[x, z, nx, nz] = [sx + Math.cos(t) * r, sz + Math.sin(t) * r, -Math.cos(t), -Math.sin(t)]
  } else [x, z, nx, nz] = [sx - (a - sx - 2 * arc - 2 * sz), sz + r, 0, -1]

  // Stands meet halfway round each corner. Middles: far 0, right end a quarter of the way round, and so on.
  const middles = [0, sx + arc + sz, 2 * quarter]
  const nearest = middles.reduce((best, m, i) => (Math.abs(a - m) < Math.abs(a - middles[best]) ? i : best), 0)
  const side = ((nearest + (flip < 0 ? 2 : 0)) % 4) as Spot['side']
  return { x: x * flip, z: z * flip, nx: nx * flip, nz: nz * flip, side, along: a - middles[nearest] }
}

export interface Row {
  index: number
  back: number
  y: number
  tier: number
}

export function rowsOf(bowl: Bowl): Row[] {
  const rows: Row[] = []
  let back = 0
  let y = 0
  bowl.tiers.forEach((tier, t) => {
    y += tier.up
    back += tier.back
    for (let i = 0; i < tier.rows; i++) {
      rows.push({ index: rows.length, back, y, tier: t })
      back += tier.deep
      y += tier.rise
    }
  })
  return rows
}

/** Floats per seat: x y z, normal x z, metres along, row, a random number, and stand + 4 if he's in blue. */
export const SEAT = 9
/** Every so often, an aisle. */
const BAY = 15
const AISLE = 1.1

const hash = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

/**
 * The middle of the visitors' bay, as a share of the way round from the middle of the far stand. It's
 * always behind the line their side is running at, so whoever scores, scores in front of his own.
 */
export const AWAY_BAY: Record<VenueId, number> = { SUNCORP: 0.75, ACCOR_SYD: 0.25, MCG: 0.25 }

/** Is this seat in blue? Visiting fans sit together; a few always end up in the wrong stand. */
export function inBlue(id: VenueId, blueCrowd: number, round: number, roll: number): boolean {
  const home = id === 'SUNCORP' ? 'QLD' : 'NSW'
  const visitors = home === 'QLD' ? blueCrowd : 1 - blueCrowd
  const away = Math.abs(((round - AWAY_BAY[id] + 1.5) % 1) - 0.5) < visitors / 2
  const stray = roll < 0.04
  return (home === 'QLD') === (away !== stray)
}

/** Seats exactly as many as the ground holds, laid out row by row. */
export function layOutSeats(bowl: Bowl, blueCrowd: number): Float32Array {
  const rows = rowsOf(bowl)
  const lengths = rows.map((r) => perimeter(bowl, r.back))
  const pitch = lengths.reduce((a, b) => a + b, 0) / bowl.capacity
  const counts = lengths.map((l) => Math.floor(l / pitch))
  // Rounding leaves a few hundred standing. Squeeze them in, one to a row, from the front.
  let left = bowl.capacity - counts.reduce((a, b) => a + b, 0)
  for (let i = 0; left > 0; i = (i + 1) % counts.length, left--) counts[i]++

  const seats = new Float32Array(bowl.capacity * SEAT)
  let o = 0
  let id = 0
  rows.forEach((row, r) => {
    for (let c = 0; c < counts[r]; c++, id++) {
      const at = (c / counts[r]) * lengths[r]
      const bay = Math.floor(at / BAY)
      const inBay = (at - bay * BAY) / BAY
      const spot = spotAt(bowl, row.back, (bay + (inBay * (BAY - AISLE)) / BAY) * BAY)
      const roll = hash(id)
      seats[o++] = spot.x
      seats[o++] = row.y
      seats[o++] = spot.z
      seats[o++] = spot.nx
      seats[o++] = spot.nz
      // By seat, not by metre: an aisle can split a letter but it can't swallow the stroke behind it.
      seats[o++] = spot.along + inBay * AISLE
      seats[o++] = row.index
      seats[o++] = roll
      seats[o++] = spot.side + (inBlue(bowl.id, blueCrowd, at / lengths[r], hash(id + 7919)) ? 4 : 0)
    }
  })
  return seats
}
