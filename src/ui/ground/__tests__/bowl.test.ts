import { describe, expect, it } from 'vitest'
import type { VenueId } from '../../../engine'
import { BOWLS, PITCH, SEAT, layOutSeats, perimeter, spotAt } from '../bowl'
import { CARDS, CARD_ROWS, canSpell, spellOut } from '../cards'

const venues = Object.keys(BOWLS) as VenueId[]

describe('the ground', () => {
  it.each(venues)('%s has exactly as many people in it as it holds, none of them on the grass', (id) => {
    const bowl = BOWLS[id]
    const seats = layOutSeats(bowl, 0.3)
    expect(seats.length / SEAT).toBe(bowl.capacity)
    let bad = 0
    for (let i = 0; i < seats.length; i += SEAT) {
      const [x, y, z] = seats.subarray(i, i + 3)
      const onGrass = Math.abs(x) < PITCH.halfLength + PITCH.inGoal && Math.abs(z) < PITCH.halfWidth
      if (onGrass || y <= 0 || !Number.isFinite(x + y + z)) bad++
    }
    expect(bad).toBe(0)
  })

  it.each(venues)('%s is as blue as tonight says, give or take the odd stray', (id) => {
    for (const share of [0.1, 0.35, 0.8]) {
      const seats = layOutSeats(BOWLS[id], share)
      let blue = 0
      for (let i = SEAT - 1; i < seats.length; i += SEAT) if (seats[i] >= 4) blue++
      expect(Math.abs(blue / BOWLS[id].capacity - share)).toBeLessThan(0.05)
    }
  })

  it.each(venues)('%s joins up all the way round', (id) => {
    const bowl = BOWLS[id]
    const total = perimeter(bowl, 5)
    for (let at = 0; at < total; at += 0.5) {
      const [a, b] = [spotAt(bowl, 5, at), spotAt(bowl, 5, at + 0.5)]
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.51)
    }
  })
})

describe('the cards', () => {
  it('has a letter for everything the crowd is asked to hold up', () => {
    for (const words of ['MAROON', 'QUEENSLAND', 'NSW', ...Object.values(CARDS)]) {
      expect(canSpell(words), words).toBe(true)
      expect(Math.max(...spellOut(words))).toBeLessThan(1 << CARD_ROWS)
    }
  })
})
